package com.tierdrop.app.ui

import android.os.SystemClock
import androidx.activity.compose.BackHandler
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.withInfiniteAnimationFrameMillis
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.asPaddingValues
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.draw.scale
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.CompositingStrategy
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.input.pointer.PointerEventPass
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.LifecycleStartEffect
import coil3.SingletonImageLoader
import coil3.compose.AsyncImage
import coil3.request.CachePolicy
import coil3.request.ImageRequest
import com.tierdrop.app.AppModel
import com.tierdrop.app.BuildConfig
import com.tierdrop.app.GroupResult
import com.tierdrop.app.ListCard
import com.tierdrop.app.Mood
import com.tierdrop.app.Party
import com.tierdrop.app.PartyPlayer
import com.tierdrop.app.Room
import com.tierdrop.app.Screen
import com.tierdrop.app.engine.FINAL
import com.tierdrop.app.engine.TIERS
import com.tierdrop.app.say
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

private val names = KeyboardOptions(KeyboardCapitalization.Words, imeAction = ImeAction.Done)

// --- getting into a party --------------------------------------------------------------------

/** Opens a party on a list. Asks for a name first if there isn't one yet. */
@Composable
internal fun StartParty(m: AppModel, listId: String, text: String, modifier: Modifier = Modifier, look: Look = Look.Sun) {
    val scope = rememberCoroutineScope()
    var asking by rememberSaveable { mutableStateOf(false) }
    var name by rememberSaveable { mutableStateOf(m.api.userName ?: "") }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    val go = { name: String ->
        if (!busy && name.isNotBlank()) scope.launch {
            busy = true
            error = null
            try { val code = m.api.startParty(listId, name); asking = false; m.join(code) } catch (e: Exception) { error = e.say(); asking = true } finally { busy = false }
        }
    }
    Btn(if (busy) "Opening…" else text, modifier, look, !busy) { val known = m.api.userName; if (known != null) { name = known; go(known) } else asking = true }
    if (asking) AlertDialog(
        { asking = false }, containerColor = C.card, title = { Title("What do they call you?", size = 24) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Body("Everyone in the party sees this name.", size = 16, color = C.muted)
                Field(name, { name = it.take(24) }, "Your name", keys = names, actions = KeyboardActions { go(name) })
                error?.let { Body(it, size = 15, color = C.bad) }
            }
        },
        confirmButton = { Btn(if (busy) "Opening…" else "Open the party", small = true, enabled = !busy && name.isNotBlank()) { go(name) } }, dismissButton = { Link("Not now") { asking = false } },
    )
}

/** The multiplayer strip on the home page: start a party, or type a code to join one. */
@Composable
internal fun PartyBar(m: AppModel, listId: String) = Column(Modifier.padding(top = 20.dp).fillMaxWidth().clip(RoundedCornerShape(30.dp)).background(C.soft).padding(16.dp, 14.dp), Arrangement.spacedBy(12.dp)) {
    var code by rememberSaveable { mutableStateOf("") }
    Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
        Row(horizontalArrangement = Arrangement.spacedBy((-16).dp)) { for (e in listOf("🦊", "🐼", "🦄")) Icon3D(e, Modifier.size(50.dp)) }
        Column { Title("Better with friends", size = 22); Body("Same cards, same time. See who picks what.", size = 14, color = C.muted) }
    }
    Row(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
        StartParty(m, listId, "Start a party", Modifier.weight(1.3f))
        Field(code, { code = it.uppercase().filter { c -> c in 'A'..'Z' }.take(4) }, "CODE", Modifier.weight(.8f), KeyboardOptions(KeyboardCapitalization.Characters, false, imeAction = ImeAction.Go), KeyboardActions { m.join(code) })
        Btn("Join", small = true, enabled = code.length == 4) { m.join(code) }
    }
}

// --- the party -------------------------------------------------------------------------------

@Composable
fun PartyScreen(m: AppModel, code: String) {
    val r = remember(code) { m.room(code) }
    val view = LocalView.current
    // Nobody's phone should fall asleep while the others are still thinking.
    DisposableEffect(Unit) { view.keepScreenOn = true; onDispose { view.keepScreenOn = false } }
    LifecycleStartEffect(r, r.gone) {
        val job = if (r.gone) null else m.follow(r)
        onStopOrDispose { job?.cancel() }
    }
    val p = r.party
    val me = p?.players?.find { it.id == p.you }
    // Every picture is fetched in the lobby, so nobody loses time on a card that's still loading.
    val context = LocalContext.current
    LaunchedEffect(p?.list?.id) { for (item in p?.list?.items.orEmpty()) picture(item)?.let { SingletonImageLoader.get(context).enqueue(ImageRequest.Builder(context).data(it).memoryCachePolicy(CachePolicy.DISABLED).build()) } }
    Box(Modifier.fillMaxSize()) {
        when {
            r.gone -> Page(m) {
                Column(Modifier.fillMaxWidth().padding(top = 40.dp), Arrangement.spacedBy(14.dp), Alignment.CenterHorizontally) {
                    Drip(120.dp, Mood.Cry)
                    Title("No party here", size = 34)
                    Body("Check the code. Rooms also close when nobody has played for a while, or when their list is taken down.", color = C.muted, align = TextAlign.Center)
                    Btn("Back") { m.back() }
                }
            }
            p == null -> Column(Modifier.fillMaxSize().safeDrawingPadding()) {
                Cross("Back") { m.back() }
                Column(Modifier.fillMaxSize().padding(30.dp), Arrangement.spacedBy(16.dp, Alignment.CenterVertically), Alignment.CenterHorizontally) { Bobbing(110, Mood.Wow); r.error?.let { Title(it, size = 22, align = TextAlign.Center) } }
            }
            me == null -> Join(m, r, p)
            p.phase == "lobby" -> Lobby(m, r, p, me)
            p.phase == "end" && p.result != null -> key(p.result.id) { End(m, r, p, p.result, me) }
            else -> Table(m, r, p, me)
        }
        if (r.lost) Box(Modifier.align(Alignment.TopCenter).safeDrawingPadding().padding(top = 62.dp).clip(CircleShape).background(C.ink).padding(18.dp, 9.dp).semantics { liveRegion = LiveRegionMode.Polite }) { Body("Lost the connection. Trying again…", size = 15, color = Color.White) }
    }
}

/** A full-colour page in the list's colour. */
@Composable
private fun Hall(id: String, onBack: () -> Unit, content: @Composable ColumnScope.() -> Unit) {
    val (color, edge) = C.poster(id)
    LightBars(true)
    Box(Modifier.fillMaxSize().background(color)) {
        Rays(edge.copy(alpha = .55f), at = Offset(.5f, .3f))
        Column(Modifier.align(Alignment.TopCenter).widthIn(max = 620.dp).fillMaxSize().verticalScroll(rememberScrollState()).safeDrawingPadding().imePadding().padding(18.dp, 14.dp, 18.dp, 26.dp), Arrangement.spacedBy(14.dp), Alignment.CenterHorizontally, content)
        Box(Modifier.safeDrawingPadding().padding(4.dp)) { Cross("Leave the party", Color.White, onBack) }
    }
}

@Composable
private fun Join(m: AppModel, r: Room, p: Party) = Hall(p.list.id, { m.back() }) {
    var name by rememberSaveable { mutableStateOf(m.api.userName ?: "") }
    val go = { if (name.isNotBlank() && !r.busy) m.act(r) { m.api.joinParty(r.code, name) } }
    Fan(p.list.items, Modifier.padding(top = 24.dp).widthIn(max = 260.dp))
    val host = p.players.find { it.id == p.hostId }
    Title(if (host != null) "${host.name}'s party" else "Join the party", size = 38, color = Color.White, align = TextAlign.Center)
    Body(p.list.title + if (p.phase != "lobby") ". They've started, but you can jump in." else "", size = 19, color = Color.White, align = TextAlign.Center)
    Crowd(p)
    Field(name, { name = it.take(24) }, "Your name", Modifier.widthIn(max = 380.dp), names, KeyboardActions { go() })
    Btn(if (r.busy) "Joining…" else "Join in", Modifier.widthIn(max = 380.dp).fillMaxWidth(), Look.Sun, !r.busy && name.isNotBlank()) { go() }
    r.error?.let { Body(it, color = Color.White, align = TextAlign.Center) }
}

@Composable
private fun Crowd(p: Party, onKick: ((PartyPlayer) -> Unit)? = null) = FlowRow(Modifier.padding(top = 12.dp), Arrangement.spacedBy(10.dp, Alignment.CenterHorizontally), Arrangement.spacedBy(16.dp)) {
    for (x in p.players) key(x.id) {
        Box(Modifier.width(96.dp).graphicsLayer { alpha = if (x.here) 1f else .4f; compositingStrategy = CompositingStrategy.ModulateAlpha }, Alignment.TopCenter) {
            Column(horizontalAlignment = Alignment.CenterHorizontally) { Icon3D(x.face, Modifier.size(78.dp).slam()); Tag(if (x.id == p.you) "${x.name} (you)" else x.name, size = 15) }
            if (x.id == p.hostId) Icon3D("👑", Modifier.offset(y = (-18).dp).size(38.dp).rotate(8f))
            if (onKick != null && x.id != p.you) Box(Modifier.align(Alignment.TopEnd).offset(10.dp, (-14).dp)) { Cross("Remove ${x.name}", Color.White) { onKick(x) } }
        }
    }
}

@Composable
private fun Lobby(m: AppModel, r: Room, p: Party, me: PartyPlayer) {
    val context = LocalContext.current
    var picking by rememberSaveable { mutableStateOf(false) }
    var kick by remember { mutableStateOf<PartyPlayer?>(null) }
    val boss = p.hostId == me.id
    val here = p.players.count { it.here }
    var count by remember { mutableStateOf(p.players.size) }
    LaunchedEffect(p.players.size) { if (p.players.size > count) m.sounds.play("drop", 1.15f); count = p.players.size }
    BackHandler { m.leave(r) }
    kick?.let { x -> Ask("Remove ${x.name} from the party?", "Remove", { kick = null }) { kick = null; m.act(r) { m.api.hostParty(r.code, "kick", "id" to x.id) } } }
    Hall(p.list.id, { m.leave(r) }) {
        Column(Modifier.padding(horizontal = 44.dp), horizontalAlignment = Alignment.CenterHorizontally) {
            Body("Ranking", color = Color.White)
            Title(p.list.title, size = 26, color = Color.White, align = TextAlign.Center)
        }
        val edge = C.poster(p.list.id).second
        Row(Modifier.padding(bottom = 8.dp).drawBehind { drawRoundRect(edge, Offset(0f, 8.dp.toPx()), size, CornerRadius(32.dp.toPx())) }.clip(RoundedCornerShape(32.dp)).background(Color.White).padding(20.dp, 18.dp), Arrangement.spacedBy(16.dp), Alignment.CenterVertically) {
            Column(Modifier.weight(1f, false), horizontalAlignment = Alignment.CenterHorizontally) {
                Body("Party code", size = 15, color = Color(0xFF5D6480))
                Title(p.code, Modifier.testTag("code").semantics { contentDescription = "Party code ${p.code.toList().joinToString(" ")}" }, 58, C.ink)
                Btn("Invite friends", small = true) { shareText(context, "Rank \"${p.list.title}\" with me on Tierdrop. Party code: ${p.code}\n${BuildConfig.BASE_URL}/p/${p.code}") }
            }
            AsyncImage("${BuildConfig.BASE_URL}/p/${p.code}/qr", "QR code that opens this party", Modifier.size(112.dp))
        }
        Crowd(p, if (boss) { x -> kick = x } else null)
        r.error?.let { Body(it, color = Color.White, align = TextAlign.Center) }
        if (boss) {
            Btn(if (here < 2) "Waiting for someone to join…" else "Start with $here players", Modifier.padding(top = 10.dp).fillMaxWidth(), Look.Sun, here >= 2 && !r.busy) { m.act(r) { m.api.hostParty(r.code, "start") } }
            Btn(if (picking) "Keep this list" else "Pick another list", Modifier.fillMaxWidth(), Look.Glass, small = true) { picking = !picking }
            if (picking) PickList(m, p.list.id) { l -> m.act(r, { if (it) picking = false }) { m.api.hostParty(r.code, "list", "listId" to l.id) } }
        } else Waiting("Waiting for ${p.players.find { it.id == p.hostId }?.name ?: "the host"} to start", Color.White)
    }
}

@Composable
private fun Waiting(text: String, color: Color = C.text) = Row(Modifier.padding(vertical = 12.dp), Arrangement.spacedBy(12.dp), Alignment.CenterVertically) { Bobbing(58, Mood.Wow); Title(text, Modifier.weight(1f, false), 20, color) }

@Composable
private fun PickList(m: AppModel, current: String, onPick: (ListCard) -> Unit) {
    var search by rememberSaveable { mutableStateOf("") }
    var lists by remember { mutableStateOf<List<ListCard>?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    LaunchedEffect(search) {
        if (search.isNotEmpty()) delay(300)
        try { lists = m.api.lists("hot", search, 0).lists; error = null } catch (e: Exception) { error = e.say() }
    }
    Column(Modifier.fillMaxWidth(), Arrangement.spacedBy(14.dp)) {
        Field(search, { search = it }, "Search lists", keys = KeyboardOptions(imeAction = ImeAction.Search))
        error?.let { Body(it) }
        if (lists?.isEmpty() == true) Body("No lists found.")
        for (row in lists.orEmpty().filter { it.id != current }.chunked(2)) Row(horizontalArrangement = Arrangement.spacedBy(14.dp)) {
            for (l in row) Box(Modifier.weight(1f)) { ListTile(l) { onPick(l) } }
            if (row.size == 1) Box(Modifier.weight(1f))
        }
    }
}

/** The cards themselves: the same stages as playing alone, plus a clock and everyone's faces. */
@Composable
private fun Table(m: AppModel, r: Room, p: Party, me: PartyPlayer) {
    var leaving by remember { mutableStateOf(false) }
    BackHandler { leaving = true }
    if (leaving) AlertDialog(
        { leaving = false }, containerColor = C.card, title = { Title("Leaving already?") }, text = { Body("The others will carry on without you.") },
        confirmButton = { Btn("Keep playing", small = true) { leaving = false } }, dismissButton = { Link("Leave") { m.leave(r) } },
    )
    var touch by remember { mutableStateOf<Offset?>(null) }
    val safe = WindowInsets.safeDrawing.asPaddingValues()
    val pad = PaddingValues(top = safe.calculateTopPadding() + 74.dp, bottom = safe.calculateBottomPadding())
    val show = p.phase == "show"
    val done = me.done || r.mine == p.n
    val q = p.question
    var dusk by remember(p.n) { mutableStateOf(false) }
    val ink = !show && GAME_INFO.getValue(q?.g ?: FINAL).ink && !dusk
    val color = if (ink) C.ink else Color.White
    LightBars(!ink)
    LaunchedEffect(p.n, show) {
        m.sounds.play(if (show) "roll" else "swoosh", if (show) 1.6f else 1f)
        if (show) { delay(350); m.sounds.play(when (p.verdict?.mood) { "wow" -> "hot"; "cry" -> "slow"; else -> "pick" }) }
    }
    // Quick ticks warn that time is running out.
    LaunchedEffect(p.n, show, done) {
        if (show || done || q?.g == "blitz" || p.left < 3000) return@LaunchedEffect
        delay(p.left - 3000)
        for (k in 0..2) { m.sounds.play("tick", 1 + k * .2f); delay(1000) }
    }
    Box(Modifier.fillMaxSize().testTag("stage").background(C.night).pointerInput(Unit) {
        awaitPointerEventScope { while (true) awaitPointerEvent(PointerEventPass.Initial).changes.firstOrNull { it.pressed && !it.previousPressed }?.let { touch = it.position } }
    }) {
        // The verdict on the last card stays underneath while the next stage opens over it.
        val before = r.before
        if (!show && before?.verdict != null && before.n == p.n - 1) key("verdict ${before.n}") { Outcome(before, touch, pad, false) }
        if (q != null) key("card ${p.n}") {
            var intro by remember { mutableStateOf(r.intros.getOrPut(p.n) { q.g != FINAL && m.sounds.firstTime(q.g) }) }
            Opening(touch, !show && !done, GAME_INFO.getValue(q.g).color) {
                if (intro) Intro(q.g) { intro = false; r.intros[p.n] = false }
                else GameStage(q.g, q.i.map { p.list.items[it] }, null, pad, m.sounds::play, { dusk = it }) { m.answer(r, p.n, it) }
            }
        }
        if (show && p.verdict != null) key("verdict ${p.n}") { Outcome(p, touch, pad, true) }
        Row(Modifier.align(Alignment.TopCenter).widthIn(max = 720.dp).padding(top = safe.calculateTopPadding()).padding(6.dp), Arrangement.spacedBy(4.dp), Alignment.CenterVertically) {
            Cross("Leave the party", color) { leaving = true }
            Column(Modifier.weight(1f), Arrangement.spacedBy(5.dp), Alignment.CenterHorizontally) {
                key(p.n, show) { Clock(p.left, p.time, show) }
                Row(horizontalArrangement = Arrangement.spacedBy(3.dp)) {
                    for (x in p.players) key(x.id) {
                        val ready = x.done || (x.id == me.id && done)
                        val big by animateFloatAsState(if (ready) 1f else .84f, spring(Spring.DampingRatioMediumBouncy), label = "ready")
                        Box(Modifier.semantics { contentDescription = x.name; stateDescription = if (ready) "answered" else "thinking" }) { Icon3D(x.face, Modifier.size(28.dp).scale(big).alpha(if (!x.here) .2f else if (ready) 1f else .45f)) }
                    }
                }
            }
            Box(Modifier.size(48.dp).clip(CircleShape).clickable(role = Role.Switch) { m.sounds.toggle() }.semantics { contentDescription = "Sound"; stateDescription = if (m.sounds.on) "On" else "Off" }, Alignment.Center) { Speaker(m.sounds.on, color) }
        }
        val others = p.players.filter { it.here && !it.done && it.id != me.id }
        val text = if (r.failed) "That one didn't get through. Check your connection." else when (others.size) { 0 -> "And the verdict is…"; 1 -> "Waiting for ${others[0].name}"; else -> "Waiting for ${others.size} others" }
        AnimatedVisibility(done && !show, Modifier.align(Alignment.BottomCenter), enter = slideInVertically(spring(Spring.DampingRatioMediumBouncy, Spring.StiffnessMedium)) { it }, exit = slideOutVertically { it }) {
            Row(Modifier.padding(bottom = pad.calculateBottomPadding() + 12.dp, start = 14.dp, end = 14.dp).semantics(true) { liveRegion = LiveRegionMode.Polite }, Arrangement.spacedBy(6.dp), Alignment.CenterVertically) {
                Drip(66.dp, if (r.failed) Mood.Cry else Mood.Smug)
                Box(Modifier.clip(RoundedCornerShape(22.dp, 22.dp, 22.dp, 6.dp)).background(C.ink).padding(18.dp, 13.dp)) { Title(text, size = 20, color = Color.White) }
            }
        }
    }
}

/** Drains over the time that's left. Follows the real clock, so it's right even with animations switched off. */
@Composable
private fun Clock(left: Long, time: Long, calm: Boolean) {
    val end = remember { SystemClock.elapsedRealtime() + left }
    var now by remember { mutableLongStateOf(end - left) }
    LaunchedEffect(Unit) { while (now < end) withInfiniteAnimationFrameMillis { now = SystemClock.elapsedRealtime() } }
    Box(Modifier.fillMaxWidth().height(11.dp).semantics { contentDescription = "Time left" }.clip(CircleShape).background(Color.Black.copy(alpha = .2f)).drawBehind {
        val at = if (time > 0) ((end - now).toFloat() / time).coerceIn(0f, 1f) else 0f
        val color = if (calm) Color.White.copy(alpha = .55f) else lerp(C.sun, Color.White, ((at - .2f) * 8).coerceIn(0f, 1f))
        if (at > 0) drawRoundRect(color, size = Size(size.width * at, size.height), cornerRadius = CornerRadius(size.height / 2))
    })
}

/** Who picked what. */
@Composable
private fun Outcome(p: Party, touch: Offset?, pad: PaddingValues, live: Boolean) = Opening(touch, live, C.night) {
    val v = p.verdict!!
    val by = p.players.associateBy { it.id }
    val face = if (v.picks.size > 4) 32.dp else 44.dp
    val art = when (v.picks.size) { 1, 2 -> 116.dp; 3 -> 96.dp; else -> 72.dp }
    Column(Modifier.align(Alignment.TopCenter).widthIn(max = 660.dp).fillMaxSize().padding(pad).padding(16.dp, 10.dp), Arrangement.spacedBy(14.dp), Alignment.CenterHorizontally) {
        Row(Modifier.semantics { if (live) liveRegion = LiveRegionMode.Assertive }, Arrangement.spacedBy(10.dp), Alignment.CenterVertically) {
            Drip(84.dp, when (v.mood) { "wow" -> Mood.Wow; "smug" -> Mood.Smug; "cry" -> Mood.Cry; else -> Mood.Happy })
            Title(v.text, Modifier.weight(1f, false).slam(80), 30, Color.White)
        }
        Column(Modifier.weight(1f).fillMaxWidth().verticalScroll(rememberScrollState()), Arrangement.spacedBy(12.dp, Alignment.CenterVertically)) {
            v.picks.forEachIndexed { k, g ->
                val lead = k == 0 && g.who.size > (v.picks.getOrNull(1)?.who?.size ?: 0)
                val x = remember { Animatable(if (live) -1.1f else 0f) }
                LaunchedEffect(Unit) { delay(120 + k * 100L); x.animateTo(0f, spring(.65f, 300f)) }
                Row(Modifier.fillMaxWidth().offset(x = 500.dp * x.value).clip(RoundedCornerShape(26.dp)).background(if (lead) C.sun else C.row).heightIn(min = art + 24.dp).padding(14.dp, 10.dp), Arrangement.spacedBy(14.dp), Alignment.CenterVertically) {
                    if (g.item != null) Sticker(p.list.items[g.item], Modifier.size(art))
                    else if (g.tier != null) Box(Modifier.size(72.dp).clip(RoundedCornerShape(20.dp)).background(C.tiers[g.tier]), Alignment.Center) { Title(TIERS[g.tier], size = 38, color = C.ink) }
                    Column(Modifier.weight(1f), Arrangement.spacedBy(6.dp)) {
                        val ink = if (lead) C.ink else Color.White
                        Title(g.label, size = if (v.picks.size > 3) 21 else 25, color = ink)
                        FlowRow(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            for (id in g.who) by[id]?.let { x -> Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) { Icon3D(x.face, Modifier.size(face)); Body(if (id == p.you) "You" else x.name, size = 16, color = ink) } }
                        }
                    }
                }
            }
        }
    }
}

// --- the end ---------------------------------------------------------------------------------

@Composable
private fun End(m: AppModel, r: Room, p: Party, g: GroupResult, me: PartyPlayer) {
    var reveal by rememberSaveable { mutableStateOf(true) }
    var picking by rememberSaveable { mutableStateOf(false) }
    val result = remember(g.id) { g.asResult() }
    BackHandler { m.leave(r) }
    if (reveal) return Reveal(m, result, "The group's", "See how you all did") { reveal = false }
    val winner = g.list.items[g.order[0]]
    PosterPage(m, g.list.id, {
        Body(if (g.name == "Guest") "The group's winner" else "${g.name} agreed on", Modifier.padding(horizontal = 30.dp), 20, Color.White, align = TextAlign.Center)
        Box(Modifier.padding(top = 46.dp), Alignment.TopCenter) { Sticker(winner, Modifier.size(250.dp)); Icon3D("👑", Modifier.offset(y = (-44).dp).size(92.dp)) }
        Title(winner.name, size = if (winner.name.length > 14) 40 else 56, color = Color.White, align = TextAlign.Center)
        Link(g.list.title, color = Color.White) { m.open(Screen.List(g.list.id)) }
    }, { m.leave(r) }) {
        Board(result)
        Column(Modifier.padding(vertical = 22.dp), Arrangement.spacedBy(12.dp)) { for (a in g.awards) Fact({ Icon3D(a.icon, Modifier.size(64.dp)) }, a.title, a.line) }
        if (g.players.size > 2 && g.players.any { it.sync != null }) {
            Title("In sync with the others", Modifier.padding(bottom = 10.dp), 24)
            for (x in g.players.sortedByDescending { it.sync ?: -1 }) Row(Modifier.padding(vertical = 4.dp), Arrangement.spacedBy(10.dp), Alignment.CenterVertically) {
                Icon3D(x.face, Modifier.size(46.dp))
                Body(x.name, Modifier.weight(1f), bold = true)
                Box(Modifier.weight(1.2f).height(14.dp).clip(CircleShape).background(C.soft)) { Box(Modifier.fillMaxWidth((x.sync ?: 0) / 100f).fillMaxHeight().clip(CircleShape).background(C.sun)) }
                Body(x.sync?.let { "$it%" } ?: "–", Modifier.width(52.dp), align = TextAlign.End)
            }
        }
        Column(Modifier.padding(vertical = 24.dp), Arrangement.spacedBy(12.dp)) {
            if (p.hostId == me.id) {
                Btn(if (picking) "Never mind" else "Next list, same people", Modifier.fillMaxWidth(), Look.Sun) { picking = !picking }
                Btn("Play this one again", Modifier.fillMaxWidth(), Look.Quiet, !r.busy) { m.act(r) { m.api.hostParty(r.code, "again") } }
                if (picking) PickList(m, g.list.id) { l -> m.act(r) { m.api.hostParty(r.code, "list", "listId" to l.id) } }
            } else Waiting("Stick around. ${p.players.find { it.id == p.hostId }?.name ?: "The host"} can start another round.")
            p.playId?.let { id -> Btn("See my own tier list", Modifier.fillMaxWidth(), Look.Quiet) { m.open(Screen.Result(id)) } }
            r.error?.let { Body(it, color = C.bad) }
        }
        Share(m, result, group = true)
        Box(Modifier.height(24.dp))
    }
}
