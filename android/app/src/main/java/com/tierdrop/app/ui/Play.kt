package com.tierdrop.app.ui

import android.content.ClipData
import android.content.ClipboardManager
import android.content.ContentValues
import android.content.Context
import android.os.Build
import android.provider.MediaStore
import androidx.activity.compose.BackHandler
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.asPaddingValues
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.requiredSize
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.GenericShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.AlertDialog
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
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
import androidx.compose.ui.draw.scale
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.input.pointer.PointerEventPass
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.zIndex
import coil3.compose.AsyncImage
import com.tierdrop.app.ApiException
import com.tierdrop.app.AppModel
import com.tierdrop.app.BuildConfig
import com.tierdrop.app.Game
import com.tierdrop.app.Item
import com.tierdrop.app.Mood
import com.tierdrop.app.Result
import com.tierdrop.app.Say
import com.tierdrop.app.Screen
import com.tierdrop.app.engine.FINAL
import com.tierdrop.app.engine.TIERS
import com.tierdrop.app.say
import java.io.File
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.sin
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

// --- playing ---------------------------------------------------------------------------------

@Composable
fun PlayScreen(m: AppModel, g: Game) {
    var leaving by remember { mutableStateOf(false) }
    val quit = { if (g.rounds.isEmpty()) m.back() else leaving = true }
    BackHandler { quit() }
    if (leaving) AlertDialog(
        { leaving = false }, containerColor = C.card, title = { Title("Leaving already?") }, text = { Body("Your picks so far will be lost.") },
        confirmButton = { Btn("Keep playing", small = true) { leaving = false } }, dismissButton = { Link("Leave") { m.back() } },
    )
    var touch by remember { mutableStateOf<Offset?>(null) }
    val safe = WindowInsets.safeDrawing.asPaddingValues()
    val pad = PaddingValues(top = safe.calculateTopPadding() + 62.dp, bottom = safe.calculateBottomPadding())
    val top = g.cards.last()
    val info = GAME_INFO.getValue(top.q?.g ?: FINAL)
    var dusk by remember(top) { mutableStateOf(false) }
    val ink = info.ink && !dusk
    LightBars(!ink)
    Box(Modifier.fillMaxSize().testTag("stage").background(C.night).pointerInput(Unit) {
        awaitPointerEventScope { while (true) awaitPointerEvent(PointerEventPass.Initial).changes.firstOrNull { it.pressed && !it.previousPressed }?.let { touch = it.position } }
    }) {
        for (c in g.cards) key(c.n) { Stage(c, c === top, touch, pad, g, m) { if (c === g.cards.last()) dusk = it } }
        val bar by animateFloatAsState(maxOf(.05f, g.progress), spring(Spring.DampingRatioLowBouncy, Spring.StiffnessLow), label = "bar")
        val color = if (ink) C.ink else Color.White
        Row(Modifier.align(Alignment.TopCenter).widthIn(max = 720.dp).padding(top = safe.calculateTopPadding()).padding(6.dp), Arrangement.spacedBy(4.dp), Alignment.CenterVertically) {
            Cross("Quit", color) { quit() }
            Box(Modifier.weight(1f).height(18.dp).clip(CircleShape).background(Color.Black.copy(alpha = .2f))) { Box(Modifier.fillMaxWidth(bar.coerceIn(0f, 1f)).fillMaxHeight().clip(CircleShape).background(Color.White)) }
            Box(Modifier.size(48.dp).clip(CircleShape).clickable(role = Role.Switch) { m.sounds.toggle() }.semantics { contentDescription = "Sound"; stateDescription = if (m.sounds.on) "On" else "Off" }, Alignment.Center) { Speaker(m.sounds.on, color) }
        }
        var last by remember { mutableStateOf(Say(Mood.Happy, "")) }
        g.say?.let { last = it }
        AnimatedVisibility(g.say != null, Modifier.align(Alignment.BottomCenter), enter = slideInVertically(spring(Spring.DampingRatioMediumBouncy, Spring.StiffnessMedium)) { it }, exit = slideOutVertically { it }) {
            Row(Modifier.padding(bottom = pad.calculateBottomPadding() + 12.dp, start = 14.dp, end = 14.dp).semantics(true) { liveRegion = LiveRegionMode.Polite }, Arrangement.spacedBy(6.dp), Alignment.CenterVertically) {
                Drip(74.dp, last.mood)
                Box(Modifier.clip(RoundedCornerShape(22.dp, 22.dp, 22.dp, 6.dp)).background(Color.White).padding(18.dp, 13.dp)) { Title(last.text, size = 21, color = C.ink) }
            }
        }
    }
}

/** One full-screen game. It opens as a growing circle from where the player last touched. */
@Composable
private fun Stage(c: Game.Card, live: Boolean, touch: Offset?, pad: PaddingValues, g: Game, m: AppModel, onDusk: (Boolean) -> Unit) {
    var intro by remember { mutableStateOf(c.intro) }
    Opening(touch, live, GAME_INFO.getValue(c.q?.g ?: FINAL).color) {
        val q = c.q
        when {
            q == null -> Column(Modifier.fillMaxSize().padding(24.dp), Arrangement.spacedBy(22.dp, Alignment.CenterVertically), Alignment.CenterHorizontally) {
                val error = g.error
                if (error == null) { Bobbing(160, Mood.Wow); Title("Adding it all up…", size = 34, color = Color.White) }
                else { Drip(150.dp, Mood.Cry); Title(error, color = Color.White, align = TextAlign.Center); Btn("Try again", look = Look.Sun) { m.save(g) } }
            }
            intro -> Intro(q.g) { intro = false }
            else -> GameStage(q.g, q.i.map { g.list.items[it] }, c.share, pad, m.sounds::play, onDusk) { m.answer(g, c, it) }
        }
    }
}

/** A full screen that opens as a growing circle from where the player last touched. */
@Composable
internal fun Opening(touch: Offset?, live: Boolean, color: Color, content: @Composable BoxScope.() -> Unit) {
    val open = remember { Animatable(0f) }
    val from = remember { touch }
    LaunchedEffect(Unit) { open.animateTo(1f, tween(480, easing = CubicBezierEasing(.3f, .1f, .2f, 1f))) }
    Box(
        Modifier.fillMaxSize().graphicsLayer {
            if (open.value < 1f) {
                clip = true
                shape = GenericShape { size, _ -> val mid = from ?: Offset(size.width / 2, size.height * .6f); addOval(Rect(mid, open.value * hypot(size.width, size.height))) }
            }
        }.background(color)
            // The card underneath is only scenery.
            .then(if (live) Modifier else Modifier.clearAndSetSemantics {}.pointerInput(Unit) { awaitPointerEventScope { while (true) awaitPointerEvent(PointerEventPass.Initial).changes.forEach { it.consume() } } }),
        content = content,
    )
}

@Composable
internal fun Speaker(on: Boolean, color: Color) = Canvas(Modifier.size(24.dp)) {
    val u = size.width / 24
    val line = Stroke(2.8f * u, cap = StrokeCap.Round, join = StrokeJoin.Round)
    val horn = Path().apply { moveTo(4 * u, 9 * u); lineTo(4 * u, 15 * u); lineTo(8 * u, 15 * u); lineTo(13 * u, 19 * u); lineTo(13 * u, 5 * u); lineTo(8 * u, 9 * u); close() }
    drawPath(horn, color); drawPath(horn, color, style = line)
    if (on) for (r in listOf(4f, 8f)) drawArc(color, -45f, 90f, false, Offset((13 - r) * u, (12 - r) * u), Size(2 * r * u, 2 * r * u), style = line)
    else { drawLine(color, Offset(17 * u, 9 * u), Offset(22 * u, 15 * u), line.width, StrokeCap.Round); drawLine(color, Offset(22 * u, 9 * u), Offset(17 * u, 15 * u), line.width, StrokeCap.Round) }
}

// --- the podium ------------------------------------------------------------------------------

@Composable
fun ResultScreen(m: AppModel, s: Screen.Result) {
    var reveal by rememberSaveable(s.id) { mutableStateOf(s.fresh) }
    Loader(s.id, { m.api.result(s.id) }, m) { r -> if (reveal) Reveal(m, r) { reveal = false } else ResultPage(m, r) }
}

/** Third, second, a drum roll, then the winner. Tap to skip. */
@Composable
internal fun Reveal(m: AppModel, r: Result, whose: String = "Your", next: String = "See my tier list", onDone: () -> Unit) {
    var step by remember { mutableIntStateOf(0) }
    val haptics = LocalHapticFeedback.current
    val items = r.list.items
    LightBars(true)
    LaunchedEffect(step) {
        // Each beat plays its sound and waits for the next one, so a tap can jump straight to the end.
        when (step) { 1 -> m.sounds.play("third"); 2 -> m.sounds.play("second"); 3 -> m.sounds.play("roll"); 4 -> m.sounds.play("win") }
        if (step > 0) haptics.performHapticFeedback(HapticFeedbackType.Confirm)
        if (step < 4) { delay(listOf(350L, 1000L, 900L, 1050L)[step]); step++ }
    }
    val won = step == 4
    Box(Modifier.fillMaxSize().background(if (won) Color(0xFF2A2560) else C.night).clickable(remember { MutableInteractionSource() }, null, !won) { step = 4 }) {
        if (won) { Rays(C.sun.copy(alpha = .28f), at = Offset(.5f, .45f)); Confetti() }
        Column(Modifier.align(Alignment.TopCenter).widthIn(max = 620.dp).fillMaxSize().safeDrawingPadding().padding(20.dp, 26.dp, 20.dp, 16.dp), horizontalAlignment = Alignment.CenterHorizontally) {
            Body(when (step) { 0 -> r.list.title; 1, 2 -> "In the top three…"; 3 -> "And ${whose.lowercase()} winner is…"; else -> "$whose winner" }, size = 23, color = Color.White)
            val name = items[r.order[0]].name
            Box(Modifier.heightIn(min = 70.dp).semantics { liveRegion = LiveRegionMode.Assertive }, Alignment.Center) { if (won) Title(name, Modifier.slam(120), if (name.length > 14) 36 else 54, C.sun, TextAlign.Center) }
            BoxWithConstraints(Modifier.weight(1f).fillMaxWidth()) {
                val h = maxHeight
                val w = maxWidth
                Row(Modifier.fillMaxSize(), Arrangement.spacedBy(8.dp), Alignment.Bottom) {
                    for ((pos, tall, color) in listOf(Triple(1, .23f, Color(0xFFC3CBE0)), Triple(0, .33f, C.sun), Triple(2, .14f, Color(0xFFE09A5F)))) {
                        val shown = step >= (if (pos == 0) 4 else 3 - pos)
                        Column(Modifier.weight(if (pos == 0) 1.3f else 1f).zIndex(if (pos == 0) 1f else 0f), horizontalAlignment = Alignment.CenterHorizontally) {
                            val side = if (pos == 0) minOf(w * .62f, h * .5f) else minOf(w * .35f, h * .32f)
                            Box(Modifier.requiredSize(side)) {
                                if (shown) Sticker(items[r.order[pos]], Modifier.falls())
                                else if (pos == 0) Sticker(items[r.order[0]], Modifier.shiver(step == 3), ColorFilter.tint(Color(0xFF565B7E), BlendMode.SrcIn))
                            }
                            if (shown) Tag(items[r.order[pos]].name, size = 15)
                            Box(Modifier.padding(top = 10.dp).fillMaxWidth().height(h * tall).clip(RoundedCornerShape(20.dp, 20.dp, 8.dp, 8.dp)).background(color), Alignment.Center) {
                                Box(Modifier.align(Alignment.TopCenter).fillMaxWidth().height(9.dp).background(Color.White.copy(alpha = .4f)))
                                Title("${pos + 1}", size = 46, color = C.ink)
                            }
                        }
                    }
                }
            }
            Btn(next, Modifier.padding(top = 22.dp).fillMaxWidth().alpha(if (won) 1f else 0f), Look.Sun, won, onClick = onDone)
        }
    }
}

@Composable
private fun Modifier.falls(): Modifier {
    val y = remember { Animatable(-1f) }
    LaunchedEffect(Unit) { y.animateTo(0f, spring(.55f, 260f)) }
    return graphicsLayer { translationY = y.value * 700.dp.toPx(); rotationZ = y.value * 20 }
}

@Composable
private fun Modifier.shiver(fast: Boolean): Modifier {
    val t by rememberInfiniteTransition(label = "shiver").animateFloat(-1f, 1f, infiniteRepeatable(tween(if (fast) 60 else 700), RepeatMode.Reverse), label = "t")
    return graphicsLayer { if (fast) translationX = t * 3.dp.toPx() else translationY = t * 5.dp.toPx() }
}

@Composable
internal fun Confetti() {
    val t = remember { Animatable(0f) }
    LaunchedEffect(Unit) { t.animateTo(1f, tween(3600, easing = LinearEasing)) }
    val colors = remember { C.tiers + Color(0xFFFF7FB0) + Color.White }
    Canvas(Modifier.fillMaxSize()) {
        for (k in 0 until 80) {
            val a = k * 2.4f
            val push = 1 - (1 - (t.value * 3).coerceAtMost(1f)).let { it * it * it }
            val far = size.minDimension * (.3f + (k * 53 % 60) / 100f) * push
            val drop = (t.value * t.value) * size.height * (1f + k % 5 * .15f)
            val at = Offset(size.width / 2 + cos(a) * far, size.height * .42f + sin(a) * far - size.minDimension * .3f * push + drop)
            rotate(t.value * (k * 97 % 900) + k * 40, at) { drawRoundRect(colors[k % 7], at, Size(10.dp.toPx(), 15.dp.toPx()), CornerRadius(3.dp.toPx())) }
        }
    }
}

// --- results ---------------------------------------------------------------------------------

@Composable
private fun ResultPage(m: AppModel, r: Result) {
    val mine = m.api.userId == r.userId
    val items = r.list.items
    val who = if (r.name == "Guest") "Someone" else r.name
    PosterPage(m, r.list.id, {
        Body(if (mine) "Your winner" else "$who's winner", size = 20, color = Color.White)
        Box(Modifier.padding(top = 46.dp), Alignment.TopCenter) { Sticker(items[r.order[0]], Modifier.size(250.dp)); Icon3D("👑", Modifier.offset(y = (-44).dp).size(92.dp)) }
        Title(items[r.order[0]].name, size = if (items[r.order[0]].name.length > 14) 40 else 56, color = Color.White, align = TextAlign.Center)
        Link(r.list.title, color = Color.White) { m.open(Screen.List(r.list.id)) }
    }) {
        Board(r)
        r.vs?.let { Clash(m, r, it, mine, who) }
        Column(Modifier.padding(vertical = 22.dp), Arrangement.spacedBy(12.dp)) {
            Fact({ Drip(56.dp, Mood.Smug) }, r.badge.title, r.badge.line)
            r.agree?.let { Fact({ Ring(it, 72) }, "In line with the crowd", "Out of ${r.list.players} players") }
            r.hotTake?.let { h -> Fact({ Sticker(items[h.item], Modifier.size(72.dp)) }, "Hottest take: ${items[h.item].name}", "#${h.mine + 1} here, #${h.crowd + 1} with the crowd") }
        }
        if (mine) Share(m, r) else Dare(m, r, who)
        Safety(m, r.list.id, r.list.authorId, r.list.author)
        Box(Modifier.height(24.dp))
    }
}

@Composable
internal fun Board(r: Result) = Board(r.list.items, r.order, r.tiers)

/** [order] is best to worst, and [tiers] has the tier of each place in it. At least [across] stickers fit side by side. */
@Composable
internal fun Board(items: List<Item>, order: List<Int>, tiers: List<Int>, across: Int = 3) = Column(Modifier.clip(RoundedCornerShape(28.dp)).background(C.board).padding(8.dp), Arrangement.spacedBy(8.dp)) {
    TIERS.forEachIndexed { t, tier ->
        val row = order.filterIndexed { pos, _ -> tiers[pos] == t }
        if (row.isNotEmpty()) Row(
            Modifier.fillMaxWidth().clip(RoundedCornerShape(21.dp)).background(C.row).drawBehind { drawRect(C.tiers[t], size = Size(62.dp.toPx(), size.height)) }, verticalAlignment = Alignment.CenterVertically,
        ) {
            Title(tier, Modifier.width(62.dp), 36, C.ink, TextAlign.Center)
            BoxWithConstraints(Modifier.weight(1f).padding(7.dp)) {
                val each = (maxWidth - 12.dp) / maxOf(across, (maxWidth / 96.dp).toInt())
                FlowRow(horizontalArrangement = Arrangement.spacedBy(3.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    for (k in row) Column(Modifier.width(each), horizontalAlignment = Alignment.CenterHorizontally) { Sticker(items[k]); Body(items[k].name, size = 13, color = Color.White, align = TextAlign.Center, maxLines = 3) }
                }
            }
        }
    }
}

@Composable
private fun Ring(value: Int, size: Int) = Box(Modifier.size(size.dp).drawBehind {
    val s = Stroke(size.dp.toPx() * .13f, cap = StrokeCap.Round)
    val i = s.width / 2
    drawCircle(C.line, this.size.width / 2 - i, style = s)
    drawArc(C.sunD, -90f, value * 3.6f, false, Offset(i, i), Size(this.size.width - 2 * i, this.size.height - 2 * i), style = s)
}, Alignment.Center) { Title("$value%", size = size * 3 / 11 + 2) }

@Composable
internal fun Fact(lead: @Composable () -> Unit, title: String, line: String) = Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(24.dp)).background(C.soft).padding(14.dp), Arrangement.spacedBy(14.dp), Alignment.CenterVertically) {
    Box(Modifier.width(74.dp), Alignment.Center) { lead() }
    Column { Title(title, size = 19); Body(line, size = 15, color = C.muted) }
}

@Composable
private fun Clash(m: AppModel, r: Result, v: Result.Versus, mine: Boolean, who: String) {
    var open by remember { mutableStateOf(false) }
    val items = r.list.items
    val them = if (v.name == "Guest") "Your friend" else v.name
    Column(Modifier.padding(top = 20.dp).fillMaxWidth().clip(RoundedCornerShape(28.dp)).background(C.soft).padding(18.dp, 22.dp, 18.dp, 8.dp), Arrangement.spacedBy(8.dp), Alignment.CenterHorizontally) {
        Row(horizontalArrangement = Arrangement.spacedBy(14.dp), verticalAlignment = Alignment.CenterVertically) {
            Column(horizontalAlignment = Alignment.CenterHorizontally) { Sticker(items[r.order[0]], Modifier.size(92.dp)); Body(if (mine) "You" else who, size = 15) }
            Ring(v.match, 104)
            Column(Modifier.clickable { m.open(Screen.Result(v.id)) }, horizontalAlignment = Alignment.CenterHorizontally) { Sticker(items[v.winner], Modifier.size(92.dp)); Body(them, size = 15) }
        }
        Title(if (v.match >= 85) "Basically the same person." else if (v.match >= 65) "You'd survive a road trip." else if (v.match >= 45) "This could get heated." else "How are you even friends?", size = 26, align = TextAlign.Center)
        v.clash?.let { Body("Biggest clash: ${items[it.item].name}. #${it.mine + 1} for ${if (mine) "you" else who}, #${it.theirs + 1} for ${if (them == "Your friend") "your friend" else them}.", align = TextAlign.Center) }
        if (open) r.order.forEachIndexed { pos, k ->
            val other = v.order[pos]
            Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp)).background(if (k == other) C.sun.copy(alpha = .32f) else Color.Transparent), verticalAlignment = Alignment.CenterVertically) {
                Sticker(items[k], Modifier.size(44.dp)); Body(items[k].name, Modifier.weight(1f).padding(4.dp), 14)
                Title("${pos + 1}", size = 18)
                Body(items[other].name, Modifier.weight(1f).padding(4.dp), 14, align = TextAlign.End); Sticker(items[other], Modifier.size(44.dp))
            }
        }
        Link(if (open) "Hide side by side" else "See side by side") { open = !open }
    }
}

@Composable
private fun Dare(m: AppModel, r: Result, who: String) = Column(Modifier.fillMaxWidth(), Arrangement.spacedBy(10.dp), Alignment.CenterHorizontally) {
    val scope = rememberCoroutineScope()
    var busy by remember { mutableStateOf(false) }
    var note by remember { mutableStateOf("") }
    Bobbing(90, Mood.Wow)
    Title("Think ${if (who == "Someone") "they" else who} got it wrong?", align = TextAlign.Center)
    Body("Play the same list and see how well you match.", color = C.muted, align = TextAlign.Center)
    Btn(if (busy) "Loading…" else "Play it and compare", Modifier.fillMaxWidth(), enabled = !busy) {
        busy = true
        scope.launch { try { m.play(m.api.list(r.list.id), r.id) } catch (e: Exception) { note = e.say() } finally { busy = false } }
    }
    if (note.isNotEmpty()) Body(note, color = C.bad)
}

@Composable
internal fun ColumnScope.Share(m: AppModel, r: Result, group: Boolean = false) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val clipboard = remember { context.getSystemService(ClipboardManager::class.java) }
    val kinds = remember { listOf("tiers", "winner") + if (r.hotTake != null || r.vs?.clash != null) listOf("take") else emptyList() }
    val pager = rememberPagerState { kinds.size }
    var name by rememberSaveable { mutableStateOf(if (r.name == "Guest") "" else r.name) }
    var saved by rememberSaveable { mutableStateOf(r.name) }
    var note by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    // A party's ranking has its own page, and nobody signs it.
    val page = "${if (group) "g" else "r"}/${r.id}"
    val url = "${BuildConfig.BASE_URL}/$page"
    suspend fun sign() { if (name.isNotBlank() && name.trim() != saved) { m.api.rename(name); saved = name.trim() } }
    /** Signs the card if the name changed, fetches it, then hands it to [then]. */
    fun withCard(then: suspend (File) -> String) {
        if (busy) return
        busy = true
        scope.launch { note = try { sign(); then(m.api.card(page, kinds[pager.currentPage], saved)) } catch (e: Exception) { e.say() } finally { busy = false } }
    }
    fun copy(text: String, done: String) { clipboard.setPrimaryClip(ClipData.newPlainText("Tierdrop", text)); m.sounds.play("tap"); note = done }
    Title(if (group) "Show everyone who missed it" else "Start an argument", Modifier.align(Alignment.CenterHorizontally).padding(top = 8.dp, bottom = 14.dp), 34, align = TextAlign.Center)
    if (!group) Row(horizontalArrangement = Arrangement.spacedBy(14.dp), verticalAlignment = Alignment.CenterVertically) {
        Body("Sign it")
        Field(name, { name = it.take(24) }, "Your name", Modifier.weight(1f), KeyboardOptions(KeyboardCapitalization.Words, imeAction = ImeAction.Done), KeyboardActions { defaultKeyboardAction(ImeAction.Done); scope.launch { note = try { sign(); "Signed!" } catch (e: Exception) { e.say() } } })
    }
    BoxWithConstraints(Modifier.padding(vertical = 18.dp)) {
        HorizontalPager(pager, contentPadding = PaddingValues(horizontal = (maxWidth - 232.dp) / 2), pageSpacing = 14.dp) { k ->
            val near by animateFloatAsState(if (pager.currentPage == k) 1f else .88f, label = "near")
            Box(Modifier.width(232.dp).aspectRatio(9f / 16).scale(near).alpha(near * near).clip(RoundedCornerShape(24.dp)).background(C.soft), Alignment.Center) {
                Drip(60.dp, Mood.Wow)
                AsyncImage(m.api.cardUrl(page, kinds[k], saved), listOf("Tier list card", "Winner card", "Hot take card")[k], Modifier.fillMaxSize())
            }
        }
    }
    Btn(if (busy) "Getting it ready…" else "Share this card", Modifier.fillMaxWidth(), enabled = !busy) { withCard { shareText(context, "${if (group) "Our" else "My"} #1 in \"${r.list.title}\" is ${r.list.items[r.order[0]].name}. Bet you disagree. $url", it); "" } }
    Row(Modifier.padding(top = 12.dp), Arrangement.spacedBy(10.dp)) {
        Btn("Copy emoji", Modifier.weight(1.3f), Look.Quiet, small = true) { copy("${r.grid}\n$url", "Emoji grid copied") }
        Btn("Copy link", Modifier.weight(1.2f), Look.Quiet, small = true) { copy(url, "Link copied") }
        if (Build.VERSION.SDK_INT >= 29) Btn("Save", Modifier.weight(.9f), Look.Quiet, !busy, true) { withCard { saveToGallery(context, it); "Saved to your gallery" } }
    }
    Body(note, Modifier.fillMaxWidth().padding(top = 12.dp).heightIn(min = 24.dp).semantics { liveRegion = LiveRegionMode.Polite }, color = C.good, align = TextAlign.Center)
    if (!group) Row(Modifier.align(Alignment.CenterHorizontally)) {
        Link("Play again", color = C.link) { m.open(Screen.List(r.list.id)) }
        Link("Make your own", color = C.link) { m.open(Screen.Create) }
    }
}

private suspend fun saveToGallery(context: Context, file: File) = withContext(Dispatchers.IO) {
    val values = ContentValues().apply {
        put(MediaStore.Images.Media.DISPLAY_NAME, "tierdrop-${System.currentTimeMillis()}.png")
        put(MediaStore.Images.Media.MIME_TYPE, "image/png")
        if (Build.VERSION.SDK_INT >= 29) put(MediaStore.Images.Media.RELATIVE_PATH, "Pictures/Tierdrop")
    }
    val uri = context.contentResolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values) ?: throw ApiException("Couldn't save the picture.")
    context.contentResolver.openOutputStream(uri)!!.use { out -> file.inputStream().use { it.copyTo(out) } }
}
