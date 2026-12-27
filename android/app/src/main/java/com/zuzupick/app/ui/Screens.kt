package com.zuzupick.app.ui

import android.content.ActivityNotFoundException
import android.content.ClipData
import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.activity.compose.BackHandler
import androidx.activity.compose.LocalActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts.PickMultipleVisualMedia
import androidx.activity.result.contract.ActivityResultContracts.PickVisualMedia
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CheckboxDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveableStateHolder
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.blur
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.PointerEventPass
import androidx.compose.ui.input.pointer.PointerEventType
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.core.content.FileProvider
import androidx.core.net.toUri
import coil3.SingletonImageLoader
import coil3.request.CachePolicy
import coil3.request.ImageRequest
import coil3.size.Size
import com.zuzupick.app.AppModel
import com.zuzupick.app.BuildConfig
import com.zuzupick.app.Game
import com.zuzupick.app.Go
import com.zuzupick.app.MINE
import com.zuzupick.app.MOST_ROUNDS
import com.zuzupick.app.Me
import com.zuzupick.app.PhotoSet
import com.zuzupick.app.Pic
import com.zuzupick.app.Screen
import com.zuzupick.app.Shared
import com.zuzupick.app.best
import com.zuzupick.app.say
import com.zuzupick.app.surprise
import com.zuzupick.app.times
import com.zuzupick.app.together
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeoutOrNull

@Composable
fun App(m: AppModel) {
    val fx = remember { Fx() }
    val states = rememberSaveableStateHolder()
    BackHandler(m.stack.size > 1) { m.back() }
    CompositionLocalProvider(LocalFx provides fx) {
        Box(Modifier.fillMaxSize().background(C.bg).pointerInput(Unit) {
            // Sparks fly from the finger, whoever it touched.
            awaitPointerEventScope { while (true) { val e = awaitPointerEvent(PointerEventPass.Initial); if (e.type == PointerEventType.Press) fx.finger = e.changes[0].position / density } }
        }) {
            val shake = remember { Animatable(0f) }
            LaunchedEffect(fx.hits) { if (fx.hits > 0) for (x in listOf(-1f, .7f, -.4f, 0f)) shake.animateTo(x * fx.force, tween(55)) }
            val s = m.stack.last()
            Box(Modifier.fillMaxSize().graphicsLayer { translationX = shake.value * density; translationY = shake.value * density / 2 }) {
                states.SaveableStateProvider("${m.stack.size}$s".hashCode()) {
                    when (s) {
                        Screen.Home -> Home(m)
                        is Screen.Open -> Open(m, s.set)
                        Screen.Create -> Create(m)
                        Screen.You -> You(m)
                        Screen.Credits -> Credits(m)
                        is Screen.Play -> key(s.go.id) { Play(m, s.go, fx) }
                        is Screen.Result -> Opened(m, s.id)
                        is Screen.Tug -> Tug(m, s, fx)
                    }
                }
            }
            fx.Layer()
        }
    }
}

/** Gets a set's photos ready before anyone needs them. Everyone's first photo comes first. The others wait on the phone. */
@Composable
fun Warm(set: PhotoSet?) {
    val context = LocalContext.current
    LaunchedEffect(set?.id) {
        val loader = SingletonImageLoader.get(context)
        fun ask(src: String) = ImageRequest.Builder(context).data(url(src)).size(Size.ORIGINAL)
        set?.pics?.map { loader.enqueue(ask(it.src).build()) }?.forEach { it.job.await() }
        for (s in set?.pics.orEmpty().flatMap { it.more }) loader.enqueue(ask(s.src).memoryCachePolicy(CachePolicy.DISABLED).build()).job.await()
    }
}

@Composable
fun Bar(text: String, leave: () -> Unit, label: String = "Leave") = Box(Modifier.fillMaxWidth().background(Brush.verticalGradient(listOf(Color(0x80000000), Color.Transparent))).statusBarsPadding().height(48.dp)) {
    Cross(label, onClick = leave)
    Words(text, Modifier.align(Alignment.Center).padding(horizontal = 50.dp), 16, align = TextAlign.Center, lines = 1)
}

private fun share(context: Context, what: Intent) = try { context.startActivity(Intent.createChooser(what, null)) } catch (_: ActivityNotFoundException) {}
fun send(context: Context, text: String) = share(context, Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text))

// --- one set ------------------------------------------------------------------------------------

/** What it's played with is up to whoever made it, so all there is to do here is play. */
@Composable
private fun Open(m: AppModel, set: PhotoSet) {
    val context = LocalContext.current
    val mine = set.id == MINE
    Warm(set)
    Column(Modifier.fillMaxSize().statusBarsPadding()) {
        Cross("Back", Modifier.padding(start = 4.dp)) { m.back() }
        Column(Modifier.weight(1f).verticalScroll(rememberScrollState()).navigationBarsPadding().padding(16.dp, 0.dp, 16.dp, 30.dp), Arrangement.spacedBy(12.dp)) {
            val start = { m.sounds.play("swoosh"); m.play(set) }
            Tap(start, Modifier.fillMaxWidth().height(480.dp).clip(RoundedCornerShape(26.dp)), set.title, give = .985f) {
                Row(Modifier.fillMaxSize(), Arrangement.spacedBy(2.dp)) { for (p in set.pics.take(3)) Photo(p.copy(wide = false, more = emptyList()), Modifier.weight(1f).fillMaxHeight(), 0) }
                Column(Modifier.fillMaxSize().background(Brush.verticalGradient(0f to Color.Transparent, .25f to Color.Transparent, .8f to Color(0xE8000000))).padding(20.dp), Arrangement.Bottom, Alignment.CenterHorizontally) {
                    Words(set.title, size = 38, align = TextAlign.Center)
                    Words(listOfNotNull(set.author?.let { "by ${if (it == "Guest") "someone" else it}" }, if (mine) "Only on this phone" else "${set.pics.size} in it", times(set.plays).takeIf { set.plays > 0 }).joinToString(" · "), Modifier.padding(top = 4.dp, bottom = 14.dp), 15, C.faint, TextAlign.Center)
                    val beat by rememberInfiniteTransition(label = "beat").animateFloat(1f, 1.03f, infiniteRepeatable(tween(800), RepeatMode.Reverse), label = "beat")
                    Btn("Play", Modifier.fillMaxWidth().graphicsLayer { scaleX = beat; scaleY = beat }.heightIn(min = 62.dp), onClick = start)
                    Words(set.games.let { if (it.size == 1) it[0].title else "${it.size} rounds, a different game every time" }, Modifier.padding(top = 8.dp), 14, C.faint, TextAlign.Center)
                }
            }
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                if (mine) Btn("Edit or get a link", Modifier.weight(1f), quiet = true) { m.open(Screen.Create) }
                else {
                    Btn("Play live", Modifier.weight(1f), quiet = true) { m.sounds.play("swoosh"); m.tug(set.id) }
                    Btn("Share", Modifier.weight(1f), quiet = true) { send(context, "${set.title}: who's your number one? ${BuildConfig.BASE_URL}/set/${set.id}") }
                }
            }
            Words("Who's in it", Modifier.padding(top = 8.dp), 22)
            val top = set.top
            LazyRow(Modifier.edge(), contentPadding = PaddingValues(horizontal = 16.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                if (top != null) item { Box(Modifier.size(96.dp, 124.dp).clip(RoundedCornerShape(14.dp)).border(3.dp, C.gold, RoundedCornerShape(14.dp))) { Photo(top.pic, Modifier.fillMaxSize()); Pill("#1 · ${top.share}%", Modifier.padding(7.dp), C.gold, 12) } }
                items(set.pics.filter { it.src != top?.src }) { Photo(it.copy(more = emptyList()), Modifier.size(96.dp, 124.dp).clip(RoundedCornerShape(14.dp))) }
            }
            Shelf("More to play", m.feed.filter { it.id != set.id }.sortedByDescending { it.heat }.take(8)) { s, _ -> SetTile(s, 2) { m.show(s.id) } }
            if (set.authorId != null) Safety(m, set)
            else if (!mine) Tap({ m.open(Screen.Credits) }, Modifier.height(48.dp)) { Words("Photo credits", size = 14, color = C.faint) }
        }
    }
}

/** What Google Play wants for anything people can publish: ways to report and to block. */
@Composable
private fun Safety(m: AppModel, set: PhotoSet) {
    var open by remember(set.id) { mutableStateOf(false) }
    var note by remember(set.id) { mutableStateOf("") }
    val scope = rememberCoroutineScope()
    fun act(said: String, work: suspend () -> Unit) = scope.launch { note = try { work(); said } catch (e: Exception) { e.say() }; open = false }
    Column {
        Tap({ open = true }, Modifier.height(48.dp)) { Words("Report or block", size = 14, color = C.faint) }
        if (note.isNotEmpty()) Words(note, color = C.gold, size = 14)
    }
    if (open) AlertDialog({ open = false }, containerColor = C.sheet, title = { Words("What's wrong with this set?", size = 20) }, confirmButton = {}, text = {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            for (r in listOf("Sexual or violent", "Hate or harassment", "Someone's private photos", "Spam")) Btn(r, Modifier.fillMaxWidth(), quiet = true) { act("Thanks, we'll look at it.") { m.api.report("set", set.id, r) } }
            Btn("Block whoever made it", Modifier.fillMaxWidth(), quiet = true) { act("You won't see sets from them any more.") { m.api.block(set.authorId!!); m.load() } }
        }
    })
}

@Composable
private fun Credits(m: AppModel) = Page("Photo credits", m::back) {
    val context = LocalContext.current
    for (p in m.ours.flatMap { it.pics }.distinctBy { it.src }) for (s in p.shots) Tap({ s.page?.let { browse(context, it) } }, Modifier.fillMaxWidth(), give = 1f) { Words("${p.name}: ${s.by}, ${s.licence}", Modifier.fillMaxWidth().padding(vertical = 5.dp), 13, C.faint) }
}

private fun browse(context: Context, url: String) = try { context.startActivity(Intent(Intent.ACTION_VIEW, url.toUri())) } catch (_: ActivityNotFoundException) {}

@Composable
private fun Page(title: String, leave: () -> Unit, content: @Composable ColumnScope.() -> Unit) = Box(Modifier.fillMaxSize().statusBarsPadding().imePadding(), Alignment.TopCenter) {
    Column(Modifier.widthIn(max = 640.dp).fillMaxSize()) {
        Cross("Back", Modifier.padding(start = 4.dp), leave)
        Column(Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(16.dp, 0.dp, 16.dp, 20.dp).navigationBarsPadding(), Arrangement.spacedBy(12.dp)) {
            Words(title, size = 34)
            content()
        }
    }
}

// --- playing ------------------------------------------------------------------------------------

/** Says what's next, for as long as it takes to read. A tap skips it. */
@Composable
private fun Next(g: Go, go: () -> Unit) {
    val at = g.rounds.size
    val last = at > 0 && at == g.games.lastIndex
    LaunchedEffect(Unit) { delay(if (at > 0) 1250 else 1050); go() }
    Tap(go, Modifier.fillMaxSize().background(C.bg), "Next: ${g.game.title}", give = 1f) {
        // Older phones can't blur, so it's mostly dark there.
        Photo((if (at > 0) g.set.pics[best(g.rounds)] else g.pics[0]).copy(wide = false), Modifier.fillMaxSize().blur(30.dp).graphicsLayer { alpha = .4f }, 0)
        Column(Modifier.padding(24.dp), Arrangement.spacedBy(8.dp), Alignment.CenterHorizontally) {
            if (g.games.size > 1) Words(if (last) "Last round" else "Round ${at + 1} of ${g.games.size}", Modifier.pops(), 18, C.gold)
            Words(g.game.title, Modifier.pops(80, 1.9f, 440), 54, align = TextAlign.Center)
            Words(if (last && g.game.crowns) "Your favourites. One winner." else g.game.line, Modifier.pops(420, .9f), 18, C.faint, TextAlign.Center)
        }
    }
}

@Composable
private fun Play(m: AppModel, g: Go, fx: Fx) {
    var saved by remember { mutableStateOf<Shared?>(null) }
    var failed by remember { mutableStateOf(false) }
    var tries by remember { mutableIntStateOf(0) }
    val mine = g.set.id == MINE
    val activity = LocalActivity.current
    fun after(go: () -> Unit) = m.ads.between(activity, go)
    LaunchedEffect(g.over, tries) {
        if (!g.over || mine || saved != null) return@LaunchedEffect
        failed = false
        try { saved = m.api.save(g.set.id, g.rounds) } catch (e: Exception) { e.say(); failed = true }
    }
    Box(Modifier.fillMaxSize()) {
        if (g.over) Finale(g.set, saved?.rounds ?: g.rounds, best(g.rounds), saved?.share, vs = g.vs, ads = m.ads.ready) {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                val r = saved
                if (r != null) Share(m, r) else if (mine) Btn("Get a link", Modifier.fillMaxWidth()) { m.replace(Screen.Create) } else Btn(if (failed) "Not saved. Try again" else "Share", Modifier.fillMaxWidth(), enabled = failed) { tries++ }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) { Btn("Again", Modifier.weight(1f), quiet = true) { after { m.sounds.play("swoosh"); m.again(g) } }; Btn("More", Modifier.weight(1f), quiet = true) { after(m::home) } }
            }
        }
        else key(g.rounds.size) {
            if (!g.ready) Next(g) { if (!g.ready) { m.sounds.play("swoosh"); g.ready = true } }
            else Playing(g.game, remember { Deal(g.pics, g.vs != null, m.sounds, fx) { rows, dealt ->
                g.ended(rows, dealt)
                m.sounds.play("win")
                if (g.over) { m.sounds.buzz(30, 50, 30, 50, 90); fx.party() }
            } })
        }
        Bar(if (!g.over && g.ready) g.game.title else "", { if (g.over) after(m::back) else m.back() })
        if (!g.over && g.games.size > 1) Row(Modifier.statusBarsPadding().padding(10.dp, 2.dp).fillMaxWidth(), Arrangement.spacedBy(5.dp)) {
            for (k in g.games.indices) Box(Modifier.weight(1f).height(4.dp).clip(RoundedCornerShape(4.dp)).background(if (k < g.rounds.size) Color.White else if (k == g.rounds.size) C.pink else Color(0x40FFFFFF)))
        }
    }
}

/** Sends the link along, or its picture. The first time it asks for a name, so friends know whose it is. */
@Composable
private fun Share(m: AppModel, r: Shared) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var asking by remember { mutableStateOf(false) }
    var name by remember { mutableStateOf(if (r.name == "Guest") "" else r.name) }
    var note by remember { mutableStateOf<String?>(null) }
    val link = "${BuildConfig.BASE_URL}/r/${r.id}"
    fun go() = scope.launch {
        val named = asking
        asking = false
        // Half a second at most: the share sheet shouldn't wait for a slow network.
        if (named && name.isNotBlank()) withTimeoutOrNull(1500) { runCatching { m.api.rename(name) } }
        send(context, "${r.set.title}: my number one is ${r.set.pics[r.best].name.ifEmpty { "in here" }}. Yours? $link")
    }
    if (asking) Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        Field(name, { name = it.take(24) }, "Your name", Modifier.weight(1f), KeyboardOptions(KeyboardCapitalization.Words, imeAction = ImeAction.Send), KeyboardActions { go() })
        Btn("Share") { go() }
    } else Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        Btn("Share", Modifier.weight(1f)) { m.sounds.play("tap"); if (name.isEmpty()) asking = true else go() }
        Btn(note ?: "Picture", Modifier.weight(1f), quiet = true) {
            scope.launch {
                note = "One moment…"
                note = try {
                    val file = FileProvider.getUriForFile(context, "${context.packageName}.files", m.api.card(r.id))
                    share(context, Intent(Intent.ACTION_SEND).setType("image/png").putExtra(Intent.EXTRA_STREAM, file).putExtra(Intent.EXTRA_TEXT, link).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION).apply { clipData = ClipData.newRawUri(null, file) })
                    null
                } catch (e: Exception) { e.say(); "Try again" }
            }
        }
    }
}

/** A finished mix someone sent around. */
@Composable
private fun Opened(m: AppModel, id: String) {
    var r by remember { mutableStateOf<Shared?>(null) }
    var note by remember { mutableStateOf<String?>(null) }
    var tries by remember { mutableIntStateOf(0) }
    LaunchedEffect(tries) { note = null; try { r = m.api.result(id) } catch (e: Exception) { note = e.say() } }
    val it = r
    Warm(it?.set)
    Box(Modifier.fillMaxSize()) {
        if (it != null) Finale(it.set, it.rounds, it.best, it.share, it.name, ads = m.ads.ready) {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Btn("My turn", Modifier.weight(1f)) { m.sounds.play("swoosh"); m.replace(Screen.Play(Go(it.set, it))) }
                Btn("More", Modifier.weight(1f), quiet = true) { m.home() }
            }
        } else Column(Modifier.align(Alignment.Center).padding(24.dp), Arrangement.spacedBy(14.dp), Alignment.CenterHorizontally) {
            Words(note ?: "One moment…", align = TextAlign.Center)
            if (note != null) Btn("Try again", quiet = true) { tries++ }
        }
        Bar("", m::back)
    }
}

// --- your own photos ----------------------------------------------------------------------------

private const val MOST = 64
private const val SHOTS = 6

@Composable
private fun Create(m: AppModel) {
    val scope = rememberCoroutineScope()
    var pics by remember { mutableStateOf(m.mine?.pics.orEmpty()) }
    var title by remember { mutableStateOf(m.mine?.title?.takeIf { it != "My photos" }.orEmpty()) }
    var chosen by remember { mutableStateOf(m.mine?.games.orEmpty()) }
    var open by remember { mutableStateOf<Int?>(null) }
    var everyone by remember { mutableStateOf(false) }
    var busy by remember { mutableStateOf(false) }
    var note by remember { mutableStateOf<String?>(null) }

    /** Kept with every change, so nothing gets lost when the app is closed halfway. */
    fun change(next: List<Pic> = pics, name: String = title, games: List<Game> = chosen) {
        // Starts with something good, so nobody has to choose. Four photos are enough for the first games.
        val some = if (pics.size < 4 && next.size >= 4 && games.isEmpty()) surprise(next.size) else games
        pics = next; title = name; chosen = some.filter { it.min <= next.size }
        m.keep(if (next.size < 4) null else PhotoSet(MINE, name.trim().ifEmpty { "My photos" }, pics = next, mix = chosen.map { it.id }))
    }
    fun read(uris: List<Uri>, then: (List<Pic>) -> Unit) = scope.launch {
        if (uris.isEmpty()) return@launch
        busy = true
        var bad = 0
        val got = uris.mapIndexedNotNull { k, u ->
            if (uris.size > 4) note = "$k of ${uris.size}…"
            try { m.own.add(u) } catch (e: Exception) { e.say(); bad++; null }
        }
        busy = false
        note = if (bad > 0) "$bad couldn't be read." else null
        then(got)
    }
    val pick = rememberLauncherForActivityResult(PickMultipleVisualMedia(MOST)) { read(it) { got ->
        val all = pics + together(got)
        if (all.size > MOST) note = "$MOST is the most that fit."
        change(all.take(MOST))
    } }
    val more = rememberLauncherForActivityResult(PickMultipleVisualMedia(SHOTS)) { read(it) { got ->
        val k = open ?: return@read
        change(pics.toMutableList().also { l -> l[k] = Pic.of(l[k].name, (l[k].shots + got.flatMap { g -> g.shots }).take(SHOTS)) })
    } }
    val images = PickVisualMediaRequest(PickVisualMedia.ImageOnly)

    val at = open
    val one = at?.let { pics.getOrNull(it) }
    BackHandler(one != null) { open = null }
    if (one != null) return Page(one.name.ifEmpty { "No name yet" }, { open = null }) {
        fun set(p: Pic) = change(pics.toMutableList().also { it[at] = p })
        for (row in (one.shots + null).take(SHOTS).chunked(2)) Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            for (s in row) Box(Modifier.weight(1f).height(210.dp).clip(RoundedCornerShape(14.dp))) {
                if (s == null) { Plus(if (busy) "One moment…" else "+ More of this one") { more.launch(images) }; return@Box }
                Photo(Pic.of("", listOf(s)), Modifier.fillMaxSize(), 0)
                if (one.shots.size > 1) Cross("Remove this photo", Modifier.align(Alignment.TopEnd)) { set(Pic.of(one.name, one.shots - s)) }
                if (s != one.shots[0]) Tap({ set(Pic.of(one.name, listOf(s) + (one.shots - s))) }, Modifier.align(Alignment.BottomCenter).padding(8.dp).fillMaxWidth().height(40.dp).clip(RoundedCornerShape(10.dp)).background(C.shade)) { Words("Show first", size = 14) }
            }
            if (row.size == 1) Box(Modifier.weight(1f))
        }
        Field(one.name, { set(one.copy(name = it.take(40))) }, "Name (you can leave it out)", keys = KeyboardOptions(KeyboardCapitalization.Words, imeAction = ImeAction.Done), actions = KeyboardActions { open = null })
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) { Btn("Remove", Modifier.weight(1f), quiet = true) { change(pics - one); open = null }; Btn("Done", Modifier.weight(1f)) { open = null } }
    }

    Page("Your own photos", m::back) {
        val short = pics.size < 4
        Words(if (pics.isEmpty()) "Pick at least four. People, cars, sandwiches, anything." else "Tap one to name it, or to add more photos of the same one.", color = C.faint, size = 15)
        for (row in (listOf<Int?>(null) + pics.indices).chunked(3)) Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            for (k in row) Box(Modifier.weight(1f).height(140.dp).clip(RoundedCornerShape(14.dp))) {
                if (k == null) Plus(if (busy) "One moment…" else "+ Photos or GIFs") { pick.launch(images) }
                else Tap({ open = k }, Modifier.fillMaxSize(), pics[k].name.ifEmpty { "Photo ${k + 1}" }) { Photo(pics[k], Modifier.fillMaxSize()); if (pics[k].more.isNotEmpty()) Pill("${pics[k].shots.size}", Modifier.align(Alignment.TopEnd).padding(6.dp)) }
            }
            repeat(3 - row.size) { Box(Modifier.weight(1f)) }
        }
        if (pics.isNotEmpty()) {
            if (!short) {
                Row(Modifier.fillMaxWidth().padding(top = 14.dp), Arrangement.SpaceBetween, Alignment.CenterVertically) { Words("Pick the games", size = 22); Btn("Surprise me", quiet = true) { m.sounds.play("roll"); change(games = surprise(pics.size)) } }
                Words("Everyone plays them in this order. The last one decides the winner.", size = 14, color = C.faint)
                for (row in Game.entries.chunked(2)) Row(Modifier.height(IntrinsicSize.Min), Arrangement.spacedBy(8.dp)) {
                    for (g in row) GameChoice(g, chosen.indexOf(g), pics.size >= g.min, pics.size >= g.min && (g in chosen || chosen.size < MOST_ROUNDS), Modifier.weight(1f)) { m.sounds.play("tap"); change(games = if (g in chosen) chosen - g else chosen + g) }
                    if (row.size == 1) Box(Modifier.weight(1f))
                }
            }
            Btn(if (short) "${4 - pics.size} more to go" else if (chosen.isEmpty()) "Pick at least one game" else "Try it", Modifier.fillMaxWidth(), enabled = !short && !busy && chosen.isNotEmpty()) { m.show(MINE) }
            Words("Until you get a link they stay on this phone.", size = 14, color = C.faint)
            Words("Send it to friends", Modifier.padding(top = 14.dp), 22)
            Field(title, { change(name = it.take(60)) }, "What's it called?", keys = KeyboardOptions(KeyboardCapitalization.Sentences, imeAction = ImeAction.Done))
            Row(Modifier.fillMaxWidth().semantics(mergeDescendants = true) { role = Role.Checkbox }, verticalAlignment = Alignment.CenterVertically) {
                Checkbox(everyone, { everyone = it }, colors = CheckboxDefaults.colors(C.pink, C.faint, Color.White))
                Column { Words("Show it to everyone on the home screen", size = 15); Words("Otherwise only people with the link can open it", size = 13, color = C.faint) }
            }
            Btn(if (busy) note ?: "One moment…" else "Get a link", Modifier.fillMaxWidth(), quiet = true, enabled = !short && !busy && chosen.isNotEmpty()) {
                if (title.isBlank()) { note = "Give it a name first."; return@Btn }
                busy = true
                val total = pics.sumOf { it.shots.size }
                scope.launch {
                    try {
                        val id = m.api.publish(PhotoSet(MINE, title, pics = pics, mix = chosen.map { it.id }), everyone) { note = "Sending $it of $total…" }
                        m.published(id)
                    } catch (e: Exception) { note = e.say(); busy = false }
                }
            }
        }
        note?.takeIf { !busy }?.let { Words(it, color = C.gold) }
    }
}

/** [at] is its place in the mix, or -1. */
@Composable
private fun GameChoice(g: Game, at: Int, fits: Boolean, enabled: Boolean, modifier: Modifier, onClick: () -> Unit) {
    val shape = RoundedCornerShape(16.dp)
    Tap(onClick, modifier.fillMaxHeight().graphicsLayer { alpha = if (enabled) 1f else .45f }.clip(shape).background(if (at >= 0) Color(0xFF4A1530) else C.glass).then(if (at >= 0) Modifier.border(2.5.dp, C.pink, shape) else Modifier).semantics { selected = at >= 0 }, g.title, enabled) {
        Column(Modifier.fillMaxSize().padding(13.dp), Arrangement.spacedBy(3.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Words(g.title, Modifier.weight(1f), 17)
                Box(Modifier.size(26.dp).clip(CircleShape).background(if (at >= 0) C.pink else C.glass), Alignment.Center) { if (at >= 0) Words("${at + 1}", size = 14) }
            }
            Words(if (fits) g.line else "Needs ${g.min} photos", size = 13, color = C.faint)
        }
    }
}

@Composable
private fun Plus(text: String, onClick: () -> Unit) = Tap(onClick, Modifier.fillMaxSize().background(C.glass)) { Words(text, Modifier.padding(8.dp), align = TextAlign.Center) }

// --- you ----------------------------------------------------------------------------------------

@Composable
private fun You(m: AppModel) {
    val activity = LocalActivity.current
    val scope = rememberCoroutineScope()
    val context = LocalContext.current
    var me by remember { mutableStateOf<Me?>(null) }
    var name by remember { mutableStateOf("") }
    var note by remember { mutableStateOf<String?>(null) }
    var sure by remember { mutableStateOf<Pair<String, suspend () -> Unit>?>(null) }
    fun act(work: suspend () -> Unit) = scope.launch { note = null; try { work() } catch (e: Exception) { note = e.say() } }
    suspend fun load() { me = m.api.me().also { if (it.user.name != "Guest") name = it.user.name } }
    LaunchedEffect(Unit) { try { load() } catch (e: Exception) { note = e.say() } }
    Page(me?.user?.name?.takeIf { it != "Guest" } ?: "You", m::back) {
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Field(name, { name = it.take(24) }, "Your name", Modifier.weight(1f), KeyboardOptions(KeyboardCapitalization.Words, imeAction = ImeAction.Done))
            Btn("Save", quiet = true) { act { m.api.rename(name); load(); note = "Name saved" } }
        }
        Btn(if (m.sounds.on) "Sound on" else "Sound off", quiet = true) { m.sounds.toggle() }
        note?.let { Words(it, color = C.gold) }
        val d = me ?: return@Page
        if (d.sets.isNotEmpty()) {
            Words("Your sets", Modifier.padding(top = 12.dp), 22)
            Tiles(d.sets) { s ->
                Tap({ m.show(s.id) }, Modifier.fillMaxSize(), s.title) { Photo(Pic.of(s.title, listOf(s.cover)), Modifier.fillMaxSize()) }
                Cross("Delete ${s.title}", Modifier.align(Alignment.TopEnd)) { sure = "Delete \"${s.title}\", its photos and everyone's results for it?" to { m.api.deleteSet(s.id); load(); m.load() } }
            }
        }
        Words("What you played", Modifier.padding(top = 12.dp), 22)
        if (d.results.isEmpty()) Words("Nothing yet.", color = C.faint)
        Tiles(d.results) { r -> Tap({ m.open(Screen.Result(r.id)) }, Modifier.fillMaxSize(), r.set) { Photo(r.top.copy(name = r.set, more = emptyList()), Modifier.fillMaxSize()) } }
        Tap({ sure = "Delete your name, sets, photos and results? This can't be undone." to { m.api.deleteMe(); m.keep(null); m.home(); m.load() } }, Modifier.padding(top = 20.dp).height(48.dp)) { Words("Delete all my data", size = 15, color = C.bad) }
        Row(horizontalArrangement = Arrangement.spacedBy(20.dp)) { for ((t, p) in listOf("Privacy" to "privacy", "Terms" to "terms")) Tap({ browse(context, "${BuildConfig.BASE_URL}/$p") }, Modifier.height(48.dp)) { Words(t, size = 14, color = C.faint) }; if (m.ads.choices && activity != null) Tap({ m.ads.choose(activity) }, Modifier.height(48.dp)) { Words("Ad choices", size = 14, color = C.faint) } }
    }
    sure?.let { (ask, work) -> AlertDialog({ sure = null }, containerColor = C.sheet, title = { Words(ask, size = 18) }, confirmButton = { Btn("Delete") { sure = null; act(work) } }, dismissButton = { Btn("Keep", quiet = true) { sure = null } }) }
}

@Composable
private fun <T> Tiles(all: List<T>, tile: @Composable androidx.compose.foundation.layout.BoxScope.(T) -> Unit) = Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
    for (row in all.chunked(3)) Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        for (x in row) Box(Modifier.weight(1f).height(140.dp).clip(RoundedCornerShape(14.dp))) { tile(x) }
        repeat(3 - row.size) { Box(Modifier.weight(1f)) }
    }
}
