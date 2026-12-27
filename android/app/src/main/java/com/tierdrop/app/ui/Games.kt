package com.tierdrop.app.ui

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.VectorConverter
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.key
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.graphics.ColorMatrix
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.boundsInRoot
import androidx.compose.ui.layout.layout
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import androidx.compose.ui.zIndex
import com.tierdrop.app.FATES
import com.tierdrop.app.Game
import com.tierdrop.app.Pic
import com.tierdrop.app.Sounds
import com.tierdrop.app.TIERS
import kotlin.math.abs
import kotlin.math.floor
import kotlin.math.log2
import kotlin.math.min
import kotlin.math.roundToInt
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/** Who came out how. What the number means depends on the game. */
typealias Row = Pair<Pic, Int>

/**
 * A game gets its photos and says how it ended. [fixed]: the photos have to stay as dealt, because a friend got the same ones.
 * The second thing [end] hears is what was really dealt, for a game that deals again itself.
 */
class Deal(val pics: List<Pic>, val fixed: Boolean, val sounds: Sounds, val fx: Fx, val end: (List<Row>, List<Pic>) -> Unit)

@Composable
fun Playing(game: Game, d: Deal) = when (game) {
    Game.Knockout -> Knockout(d)
    Game.Fmk -> Fmk(d)
    Game.Team -> Team(d)
    Game.Last -> Last(d)
    Game.Rank -> Rank(d)
    Game.Mini -> Mini(d)
    Game.King -> King(d)
}

/** Room for a game that isn't edge to edge: below the title bar, above the phone's own buttons, and not too wide. */
@Composable
private fun Table(content: @Composable BoxScope.() -> Unit) =
    Box(Modifier.fillMaxSize().statusBarsPadding().navigationBarsPadding().padding(top = 50.dp, bottom = 10.dp), Alignment.TopCenter) { Box(Modifier.widthIn(max = 640.dp).fillMaxSize(), content = content) }

@Composable
private fun Ask(text: String, small: String? = null, modifier: Modifier = Modifier) = Column(modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally) {
    Words(text, size = 21, align = TextAlign.Center, lines = 2)
    if (small != null) Words(small, size = 14, color = C.faint, align = TextAlign.Center)
}

// --- two at a time ------------------------------------------------------------------------------

/**
 * Two photos that fill the screen. The pick grows and pushes the other one off. Then the next pair closes over it,
 * or, when the winner [stays], it makes room for the next challenger. A new [round] is announced.
 * [heat] goes from 0 to 1 as the game nears its end, and everything gets louder with it.
 */
@Composable
private fun Versus(d: Deal, pair: List<Pic>, note: String, heat: Float, stays: Boolean = false, round: String? = null, badge: List<Pair<String, Boolean>?> = listOf(null, null), onPick: (Int) -> Unit) {
    val scope = rememberCoroutineScope()
    var won by remember { mutableStateOf<Int?>(null) }
    var n by remember { mutableIntStateOf(0) }
    var under by remember { mutableStateOf<Pic?>(null) }
    /** How much of the screen the first one has. */
    val split = remember { Animatable(.5f) }
    /** 0 while the pair is still outside, 1 when it's there. */
    val here = remember { Animatable(if (stays) 1f else 0f) }
    val title = remember { Animatable(0f) }
    var before by remember { mutableStateOf(round) }
    val picked by rememberUpdatedState(onPick)
    val last = heat >= 1f
    LaunchedEffect(n) {
        if (stays) { split.animateTo(.5f, tween(480, easing = Out)); return@LaunchedEffect }
        if (n > 0 && round != before) {
            before = round
            title.animateTo(1f, tween(260, easing = Thud))
            delay(420)
            title.animateTo(2f, tween(160))
            title.snapTo(0f)
        }
        here.animateTo(1f, tween(if (n == 0) 520 else 420, easing = Out))
        under = null
    }
    /** Nearly there is enough: fast players shouldn't have to wait. */
    val ready by remember { derivedStateOf { here.value > .55f && abs(split.value - .5f) < .2f } }
    fun pick(k: Int) {
        if (won != null || !ready) return
        won = k
        d.sounds.play("pick", .9f + heat * .45f)
        if (last) d.sounds.buzz(30, 30, 60) else d.sounds.buzz(12 + (heat * 14).toLong())
        d.fx.burst(if (last) GOLD else listOf(Color.White, C.gold, C.pink), .9f + heat * 1.3f)
        d.fx.jolt(5 + heat * 9)
        scope.launch {
            split.animateTo(if (k == 0) 1f else 0f, tween(520, easing = Out))
            under = pair[k]
            if (!stays) { here.snapTo(0f); split.snapTo(.5f) }
            won = null
            n++
            picked(k)
        }
    }
    BoxWithConstraints(Modifier.fillMaxSize().clipToBounds().background(C.bg)) {
        val across = maxWidth > maxHeight
        val gap = with(LocalDensity.current) { 1.5.dp.toPx() }
        if (!stays) under?.let { Photos(it, Modifier.fillMaxSize(), 27, 26.dp) }
        pair.forEachIndexed { k, p ->
            key(if (stays) p.src else "$n-$k") {
                Box(
                    Modifier.layout { m, c ->
                        val (w, h) = c.maxWidth to c.maxHeight
                        val long = if (across) w else h
                        val part = (long * if (k == 0) split.value else 1 - split.value)
                        val size = (part - gap * (1 - 2 * abs(split.value - .5f))).roundToInt().coerceAtLeast(0)
                        val start = if (k == 0) 0 else long - size
                        val away = ((1 - here.value) * (long / 2 + 40) * if (k == 0) -1 else 1).roundToInt()
                        val placed = m.measure(if (across) Constraints.fixed(size, h) else Constraints.fixed(w, size))
                        layout(w, h) { if (across) placed.place(start + away, 0) else placed.place(0, start + away) }
                    }.clipToBounds(),
                ) {
                    Tap({ pick(k) }, Modifier.fillMaxSize(), p.name.ifEmpty { "Photo ${k + 1}" }, enabled = won == null && ready, give = 1f) {
                        Photos(p, Modifier.fillMaxSize(), 27, if (k == 0 && !across) 20.dp else 26.dp)
                        badge[k]?.let { (text, hot) -> Crown(text, hot, Modifier.align(Alignment.TopCenter).then(if (k == 0 || across) Modifier.statusBarsPadding().padding(top = 46.dp) else Modifier.padding(top = 32.dp))) }
                    }
                }
            }
        }
        if (title.value > 0f) Box(Modifier.fillMaxSize().background(Color.Black.copy(alpha = .45f * if (title.value > 1f) 2 - title.value else title.value)), Alignment.Center) {
            val big = if (round == "Final") 76 else 46
            Words(round.orEmpty(), Modifier.graphicsLayer { val t = title.value; scaleX = if (t <= 1f) 1.6f - .6f * t else 1f; scaleY = scaleX; alpha = if (t <= 1f) t else 2 - t }, big, if (last) C.gold else Color.White, TextAlign.Center)
        }
        if (last) Beat()
        val seen by animateFloatAsState(if (won == null && title.value == 0f) 1f else 0f, tween(140), label = "note")
        Pill(note, Modifier.align(Alignment.Center).graphicsLayer { alpha = seen; scaleX = .8f + .2f * seen; scaleY = scaleX }, if (last) C.gold else Color(0xE60C0C10), if (last) 19 else 14)
        val warm by animateFloatAsState(heat, tween(500, easing = Out), label = "heat")
        Box(Modifier.align(Alignment.BottomStart).fillMaxWidth(warm).size(maxWidth * heat.coerceAtLeast(.001f), 4.dp).background(lerp(C.pink, C.gold, heat)))
    }
}

/** The frame around a final. */
@Composable
private fun Beat() {
    val glow by rememberInfiniteTransition(label = "beat").animateFloat(.35f, 1f, infiniteRepeatable(tween(450), RepeatMode.Reverse), label = "glow")
    Box(Modifier.fillMaxSize().border(4.dp, C.gold.copy(alpha = glow)))
}

@Composable
private fun Crown(text: String, hot: Boolean, modifier: Modifier) {
    val size = if (!hot) 1f else rememberInfiniteTransition(label = "hot").animateFloat(1f, 1.09f, infiniteRepeatable(tween(420), RepeatMode.Reverse), label = "size").value
    Pill(text, modifier.graphicsLayer { scaleX = size; scaleY = size }, if (hot) Color(0xFFFF4B3D) else C.gold, 15)
}

@Composable
private fun Knockout(d: Deal) {
    var round by remember { mutableStateOf(d.pics.take(1 shl min(4, floor(log2(d.pics.size.toFloat())).toInt()))) }
    var through by remember { mutableStateOf(emptyList<Pic>()) }
    var out by remember { mutableStateOf(emptyList<Pic>()) }
    val k = through.size * 2
    val name = when (round.size) { 2 -> "Final"; 4 -> "Semi-final"; 8 -> "Quarter-final"; else -> "Round of ${round.size}" }
    // Every round takes one fewer decision than it has photos.
    val total = round.size + out.size - through.size - 1
    Versus(d, listOf(round[k], round[k + 1]), if (round.size == 2) name else "$name · ${k / 2 + 1}/${round.size / 2}", if (total > 1) out.size / (total - 1f) else 1f, round = name) { w ->
        val (win, lose) = round[k + w] to round[k + 1 - w]
        out = listOf(lose) + out
        when {
            round.size == 2 -> d.end(listOf(win to 1) + out.take(3).mapIndexed { n, p -> p to if (n == 0) 2 else 3 }, d.pics)
            k + 2 == round.size -> { d.sounds.play("swoosh"); round = (through + win).shuffled(); through = emptyList() }
            else -> through = through + win
        }
    }
}

@Composable
private fun King(d: Deal) {
    var pair by remember { mutableStateOf(d.pics.take(2)) }
    var king by remember { mutableIntStateOf(-1) }
    var n by remember { mutableIntStateOf(2) }
    var streak by remember { mutableIntStateOf(0) }
    var reigns by remember { mutableStateOf(emptyList<Row>()) }
    val crown = "${if (streak > 2) "🔥" else "👑"} $streak in a row" to (streak > 2)
    Versus(d, pair, if (king < 0) "Who starts on the throne?" else "${d.pics.size - n + 1} left to face", (n - 2f) / (d.pics.size - 2).coerceAtLeast(1), stays = true, badge = List(2) { if (it == king) crown else null }) { w ->
        val held = w == king
        val now = if (held) streak + 1 else 1
        val past = if (held || king < 0) reigns else reigns + (pair[king] to streak)
        // Holding on for long gets a cheer, and so does ending it.
        if ((!held && streak > 2) || (held && now % 5 == 0) || now == 3) { d.sounds.play("hot"); d.fx.burst(listOf(C.orange, C.gold, Color(0xFFFF3D3D)), 2.4f, d.fx.middle) }
        if (n >= d.pics.size) return@Versus d.end(listOf(pair[w] to now) + past.sortedByDescending { it.second }.take(5), d.pics)
        pair = pair.toMutableList().also { it[1 - w] = d.pics[n] }
        king = w; n++; streak = now; reigns = past
    }
}

// --- arranging ----------------------------------------------------------------------------------

/** Photos that can be moved around. Each one slides from where it was to where it is now. */
private class Moves {
    /** Which one is under the finger, and where that is. */
    var held by mutableStateOf<Pair<Int, Offset>?>(null)
    /** Where a photo should start sliding from, when that isn't where it was. */
    val from = HashMap<Int, Rect>()
}

/** Lets photos be dragged. A plain tap stays a tap, and a swipe through someone's photos stays a swipe. */
private fun Modifier.drags(m: Moves, ghost: Size, at: (Offset) -> Int?, drop: (Int, Offset) -> Unit) = pointerInput(Unit) {
    detectDragGestures(
        onDragStart = { o -> m.held = at(o)?.let { it to o } },
        onDrag = { c, by -> m.held?.let { (k, o) -> c.consume(); m.held = k to o + by } },
        onDragCancel = { m.held = null },
        onDragEnd = { m.held?.let { (k, o) -> m.held = null; m.from[k] = around(o, ghost); drop(k, o) } },
    )
}
private fun around(o: Offset, s: Size) = Rect(Offset(o.x - s.width / 2, o.y - s.height * .6f), s)

private fun Modifier.within(rect: () -> Rect) = offset { rect().let { IntOffset(it.left.roundToInt(), it.top.roundToInt()) } }
    .layout { m, _ -> val r = rect(); val p = m.measure(Constraints.fixed(r.width.roundToInt().coerceAtLeast(0), r.height.roundToInt().coerceAtLeast(0))); layout(p.width, p.height) { p.place(0, 0) } }

@Composable
private fun Piece(k: Int, pic: Pic, target: Rect, m: Moves, size: Int, picked: Boolean, start: Rect = target, label: String = pic.name, onTap: () -> Unit) {
    val rect = remember { Animatable(m.from.remove(k) ?: start, Rect.VectorConverter) }
    LaunchedEffect(target) { m.from.remove(k)?.let { rect.snapTo(it) }; rect.animateTo(target, tween(340, easing = Out)) }
    Tap(onTap, Modifier.zIndex(if (rect.isRunning) 3f else 1f).within { rect.value }.alpha(if (m.held?.first == k) .35f else 1f).clip(RoundedCornerShape(10.dp)).then(if (picked) Modifier.border(4.dp, C.pink, RoundedCornerShape(10.dp)) else Modifier), label) {
        Photo(pic, Modifier.fillMaxSize().padding(if (picked) 3.dp else 0.dp), size)
    }
}

@Composable
private fun Ghost(m: Moves, pics: List<Pic>, size: Size) = m.held?.let { (k, o) ->
    Box(Modifier.zIndex(9f).within { around(o, size) }.graphicsLayer { rotationZ = -4f; shadowElevation = 30f }.clip(RoundedCornerShape(12.dp))) { Photo(pics[k], Modifier.fillMaxSize()) }
}

/** One by one into numbered places, moved around as often as you like, until it's locked in. */
@Composable
private fun Rank(d: Deal) = Table {
    val ten = remember { d.pics.take(10) }
    var put by remember { mutableStateOf(List<Int?>(ten.size) { null }) }
    var picked by remember { mutableStateOf<Int?>(null) }
    val m = remember { Moves() }
    val hand = ten.indices.filter { it !in put }
    val held = picked ?: hand.firstOrNull()
    fun place(pic: Int, slot: Int) {
        val next = put.map { if (it == pic) null else it }.toMutableList()
        if (next[slot] != null) {
            // Makes room by pushing the others towards the nearest gap.
            val gap = next.indices.filter { next[it] == null }.minBy { abs(it - slot) }
            val step = if (gap > slot) -1 else 1
            var k = gap
            while (k != slot) { next[k] = next[k + step]; k += step }
        }
        next[slot] = pic
        d.sounds.play("drop", .9f + put.count { it != null } * .04f); d.sounds.buzz()
        d.fx.burst(if (slot == 0) GOLD else listOf(Color.White, C.gold), if (slot == 0) 1.5f else .6f)
        put = next; picked = null
    }
    BoxWithConstraints(Modifier.fillMaxSize().padding(horizontal = 10.dp)) {
        val z = LocalDensity.current.density
        val (w, h) = constraints.maxWidth.toFloat() to constraints.maxHeight.toFloat()
        val (gap, top, foot) = Triple(6 * z, 36 * z, 60 * z)
        val rows = (ten.size + 4) / 5
        val cell = Size((w - 4 * gap) / 5, h * if (rows > 1) .15f else .18f)
        val places = List(ten.size) { k -> Rect(Offset(k % 5 * (cell.width + gap), h - foot - (rows - k / 5) * (cell.height + gap)), cell) }
        val hero = Rect(0f, top, w, places[0].top - gap)
        val ghost = Size(110 * z, 140 * z)
        val show = held ?: put[0]!!
        val now by rememberUpdatedState(Triple(put, show, ::place))
        Box(Modifier.fillMaxSize().drags(m, ghost, { o -> places.indexOfFirst { it.contains(o) }.takeIf { it >= 0 }?.let { now.first[it] } ?: now.second.takeIf { hero.contains(o) } }) { k, o ->
            // Close enough counts, because a finger covers what it's aiming for.
            val slot = places.indices.minBy { (places[it].center - o).getDistance() }
            if (o.y > places[0].top - 20 * z && now.first[slot] != k) now.third(k, slot)
        }) {
            Ask(if (hand.isEmpty()) "Happy with it? Move anything around." else "Where does this one go?")
            Box(Modifier.within { hero }.clip(RoundedCornerShape(18.dp)).background(C.sheet)) {
                key(show) { Photos(ten[show], Modifier.fillMaxSize().pops(from = .94f, ms = 260), 26) }
                if (hand.size > 1) Pill("${hand.size - 1} more to come", Modifier.align(Alignment.TopEnd).padding(10.dp))
            }
            places.forEachIndexed { k, r ->
                val label = "${k + 1}${put[k]?.let { ": ${ten[it].name}" } ?: ""}"
                Tap({
                    val p = put[k]
                    val on = picked
                    if (on != null) { if (on == p) picked = null else place(on, k) } else if (held != null) place(held, k) else if (p != null) { d.sounds.play("tap"); picked = p }
                }, Modifier.within { r }.clip(RoundedCornerShape(12.dp)).background(C.glass).border(1.5.dp, Color(0x30FFFFFF), RoundedCornerShape(12.dp)), label) {}
            }
            put.forEachIndexed { k, p -> if (p != null) key(p) { Piece(p, ten[p], places[k], m, 11, picked == p, hero, "In place ${k + 1}: ${ten[p].name}") {
                val on = picked
                if (on != null) { if (on == p) picked = null else place(on, k) } else if (held != null) place(held, k) else { d.sounds.play("tap"); picked = p }
            } } }
            places.forEachIndexed { k, r -> Pill("${k + 1}", Modifier.zIndex(4f).offset { IntOffset((r.left + 5 * z).roundToInt(), (r.top + 5 * z).roundToInt()) }, if (k == 0) C.gold else C.shade, 14) }
            Ghost(m, ten, ghost)
            Btn(if (hand.isEmpty()) "Lock it in" else "${ten.size - hand.size} of ${ten.size}", Modifier.align(Alignment.BottomCenter).fillMaxWidth(), enabled = hand.isEmpty()) { d.end(put.mapIndexed { k, p -> ten[p!!] to k + 1 }, d.pics) }
        }
    }
}

/** A real tier list, only short. Any number of people fit in a tier. */
@Composable
private fun Mini(d: Deal) = Table {
    val some = remember { d.pics.take(8) }
    var put by remember { mutableStateOf(List(5) { emptyList<Int>() }) }
    var picked by remember { mutableStateOf<Int?>(null) }
    val m = remember { Moves() }
    val hand = some.indices.filter { k -> put.none { k in it } }
    val held = picked ?: hand.firstOrNull()
    /** Goes in front of [onto], or at the end. Tier 5 is the tray, which takes people back. */
    fun place(pic: Int, tier: Int, onto: Int? = null) {
        if (onto == pic) return
        val next = put.map { t -> t.filter { it != pic }.toMutableList() }
        if (tier < 5) next[tier].run { add(indexOf(onto).takeIf { it >= 0 } ?: size, pic) }
        d.sounds.play(if (tier < 5) "drop" else "tap", 1.15f - tier * .07f); d.sounds.buzz()
        if (tier < 5) { d.fx.burst(listOf(C.tiers[tier], Color.White), if (tier == 0) 1.5f else .7f); if (tier == 0) d.fx.jolt(6f) }
        put = next; picked = null
    }
    BoxWithConstraints(Modifier.fillMaxSize().padding(horizontal = 10.dp)) {
        val z = LocalDensity.current.density
        val (w, h) = constraints.maxWidth.toFloat() to constraints.maxHeight.toFloat()
        val (gap, top) = 5 * z to 38 * z
        val tray = Rect(0f, h * .69f, w, h)
        val row = (tray.top - top - 5 * gap - 5 * z) / 5
        val tiers = List(5) { Rect(0f, top + it * (row + gap), w, top + it * (row + gap) + row) }
        val letter = 46 * z
        val cell = Size((w - 3 * gap) / 4, (tray.height - gap) / 2)
        val spots = List(some.size) { hidden -> Rect(Offset(hidden % 4 * (cell.width + gap), tray.top + hidden / 4 * (cell.height + gap)), cell) }
        val inside = row - 10 * z
        fun home(k: Int): Rect {
            val t = put.indexOfFirst { k in it }
            if (t < 0) return spots[k]
            val wide = put[t].map { inside * if (some[it].wide) 1.5f else .8f }
            // When it gets crowded, everyone makes themselves a little thinner.
            val fit = min(1f, (w - letter - 10 * z - gap * put[t].size) / wide.sum())
            val at = put[t].indexOf(k)
            val x = letter + 5 * z + (0 until at).sumOf { (wide[it] * fit + gap).toDouble() }.toFloat()
            return Rect(Offset(x, tiers[t].top + 5 * z), Size(wide[at] * fit, inside))
        }
        val homes = some.indices.map(::home)
        val ghost = Size(100 * z, 126 * z)
        val now by rememberUpdatedState(homes to ::place)
        Box(Modifier.fillMaxSize().drags(m, ghost, { o -> now.first.indexOfFirst { it.contains(o) }.takeIf { it >= 0 } }) { k, o ->
            val tier = if (o.y > tray.top) 5 else tiers.indices.minBy { abs(tiers[it].center.y - o.y) }
            now.second(k, tier, now.first.indexOfFirst { it.contains(o) }.takeIf { it >= 0 })
        }) {
            Ask(if (hand.isEmpty()) "Drag anyone to change your mind" else held?.let { some[it].name.ifEmpty { null } }?.let { "Where does $it go?" } ?: "Tap a tier")
            tiers.forEachIndexed { t, r ->
                Tap({ if (held != null) place(held, t) }, Modifier.within { r }.clip(RoundedCornerShape(14.dp)).background(C.sheet), "Put in ${TIERS[t]}", give = .99f) {
                    Box(Modifier.align(Alignment.CenterStart).width(46.dp).fillMaxHeight().background(C.tiers[t]), Alignment.Center) { Words(TIERS[t], size = 26, color = C.ink) }
                }
            }
            for (s in spots) Box(Modifier.within { s }.clip(RoundedCornerShape(10.dp)).background(Color(0x0AFFFFFF)))
            some.forEachIndexed { k, p -> key(k) {
                val inTray = k in hand
                Piece(k, p, homes[k], m, if (inTray) 13 else 0, k == held) {
                    // With somebody picked up, a tap anywhere in a tier puts them there.
                    val on = picked
                    if (on != null && on != k && !inTray) place(on, put.indexOfFirst { k in it }) else { d.sounds.play("tap"); picked = if (on == k) null else k }
                }
            } }
            Ghost(m, some, ghost)
            if (hand.isEmpty()) Btn("Lock it in", Modifier.zIndex(5f).align(Alignment.BottomCenter).fillMaxWidth().pops()) { d.end(put.flatMapIndexed { t, all -> all.map { some[it] to t } }, d.pics) }
        }
    }
}

// --- all at once --------------------------------------------------------------------------------

private val GREY = ColorFilter.colorMatrix(ColorMatrix().apply { setToSaturation(0f); this *= ColorMatrix().apply { setToScale(.55f, .55f, .55f, 1f) } })
private val DULL = ColorFilter.colorMatrix(ColorMatrix().apply { setToSaturation(.2f) })

/** Asks for one at a time. The last one standing has no say in it. */
@Composable
private fun Fmk(d: Deal) = Table {
    val rounds = min(5, d.pics.size / 3)
    var all by remember { mutableStateOf(emptyList<List<Int>>()) }
    /** Who gets which fate, by place on the screen. */
    var who by remember { mutableStateOf(listOf<Int?>(null, null, null)) }
    val asking = who.indexOf(null)
    val done = asking < 0
    fun tap(k: Int) {
        val has = who.indexOf(k)
        // Tapping someone again takes it back, and whoever was left over gets another chance.
        if (has >= 0) { d.sounds.play("tap"); who = who.mapIndexed { f, x -> if (f == has || (done && f == 2)) null else x }; return }
        val next = who.toMutableList().also { it[asking] = k }
        val left = (0..2).filter { it !in next }
        if (left.size == 1) next[next.indexOf(null)] = left[0]
        d.sounds.play(if (left.size == 1) "drop" else "pick", 1 - asking * .1f); d.sounds.buzz(20)
        d.fx.burst(listOf(C.fates[asking], Color.White), 1.1f); d.fx.jolt(6f)
        who = next
    }
    Column(Modifier.fillMaxSize(), Arrangement.spacedBy(3.dp)) {
        key(all.size, asking) { Ask(if (done) "Tap anyone to change your mind" else "Who would you ${FATES[asking].lowercase()}?", modifier = Modifier.padding(bottom = 8.dp).pops(from = .8f)) }
        for (k in 0..2) key(all.size, k) {
            val p = d.pics[all.size * 3 + k]
            val f = who.indexOf(k)
            val come = remember { Animatable(1f) }
            LaunchedEffect(Unit) { come.animateTo(0f, tween(450, k * 60, Out)) }
            Tap({ tap(k) }, Modifier.weight(1f).fillMaxWidth().graphicsLayer { translationX = come.value * size.width }.clipToBounds(), p.name.ifEmpty { "Photo ${k + 1}" }, give = 1f) {
                Photos(p, Modifier.fillMaxSize(), 22, filter = if (f == 2) GREY else null, dots = Alignment.TopEnd, left = true, low = 4.dp)
                if (f >= 0) key(f) { Box(Modifier.align(Alignment.BottomEnd).padding(14.dp, 12.dp).pops(from = 2.2f, ms = 280).graphicsLayer { rotationZ = -5f }.clip(RoundedCornerShape(12.dp)).background(C.fates[f]).padding(18.dp, 5.dp)) { Words(FATES[f], size = 28, color = if (f == 1) C.ink else Color.White) } }
            }
        }
        Btn(if (!done) "${all.size + 1} of $rounds" else if (all.size + 1 < rounds) "Next three" else "Done", Modifier.padding(12.dp, 6.dp, 12.dp, 0.dp).fillMaxWidth(), enabled = done) {
            val next = all + listOf(who.map { it!! })
            if (next.size < rounds) { d.sounds.play("swoosh"); who = listOf(null, null, null); all = next }
            else d.end(next.flatMapIndexed { r, w -> w.mapIndexed { fate, k -> d.pics[r * 3 + k] to fate } }, d.pics)
        }
    }
}

@Composable
private fun Team(d: Deal) = Table {
    val wide = min(4, d.pics.size / 5)
    var shop by remember { mutableStateOf(d.pics.take(wide * 5)) }
    var team by remember { mutableStateOf(emptyList<Int>()) }
    var no by remember { mutableStateOf(-1 to 0) }
    fun price(k: Int) = 5 - k / wide
    val left = 15 - team.sumOf(::price)
    fun tap(k: Int) {
        if (k in team) { d.sounds.play("tap"); team = team - k; return }
        val p = price(k)
        if (p > left) { d.sounds.play("drop", .7f); d.sounds.buzz(20, 40, 20); no = k to no.second + 1; return }
        d.sounds.play(if (p == left) "hot" else "pick", 1.25f - p * .07f); d.sounds.buzz(8L + p * 5)
        d.fx.burst(listOf(C.green, Color.White, C.gold), if (p == left) 2.2f else .4f + p * .2f)
        team = team + k
    }
    Column(Modifier.fillMaxSize().padding(horizontal = 10.dp), Arrangement.spacedBy(5.dp)) {
        Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally) {
            Row(verticalAlignment = Alignment.CenterVertically) { key(left) { Words("$$left", Modifier.pops(from = 1.5f), 32, C.green) }; Words(" left", size = 21) }
            Words(if (team.isEmpty()) "Spend it however you like" else "${team.size} on your team", size = 14, color = C.faint)
        }
        for (r in 0 until 5) Row(Modifier.weight(1f), Arrangement.spacedBy(5.dp), Alignment.CenterVertically) {
            Words("$${5 - r}", Modifier.width(32.dp), 21, C.green)
            for (k in r * wide until (r + 1) * wide) {
                val p = shop[k]
                val on = k in team
                val dear = !on && price(k) > left
                val shake = remember { Animatable(0f) }
                LaunchedEffect(no) { if (no.first == k) { for (x in listOf(9f, -8f, 6f, -4f, 0f)) shake.animateTo(x, tween(55)) } }
                val shape = RoundedCornerShape(11.dp)
                Tap({ tap(k) }, Modifier.weight(1f).fillMaxHeight().graphicsLayer { translationX = shake.value * density; alpha = if (dear) .35f else 1f }.clip(shape).then(if (on) Modifier.border(4.dp, C.green, shape) else Modifier), "${p.name}, $${price(k)}${if (on) ", on your team" else ""}", give = .94f) {
                    Photo(p, Modifier.fillMaxSize().padding(if (on) 3.dp else 0.dp), 12, if (dear) DULL else null)
                    if (on) Box(Modifier.align(Alignment.TopEnd).pops().size(30.dp).clip(RoundedCornerShape(bottomStart = 12.dp)).background(C.green), Alignment.Center) { Words("✓", size = 18, color = C.bg) }
                }
            }
        }
        if (team.isNotEmpty()) Btn(if (left > 0) "That's my team" else "All spent. That's my team", Modifier.fillMaxWidth()) { d.end(team.sorted().map { shop[it] to price(it) }, shop) }
        else Btn(if (d.fixed) "Same prices for both of you" else "Shuffle the prices", Modifier.fillMaxWidth(), quiet = true, enabled = !d.fixed) { d.sounds.play("roll"); shop = d.pics.shuffled().take(wide * 5) }
    }
}

private val Fall = CubicBezierEasing(.5f, 0f, .9f, .6f)
/** Nobody moves: whoever goes falls off the screen and leaves their number behind. */
@Composable
private fun Last(d: Deal) {
    val nine = remember { d.pics.take(9) }
    val out = remember { mutableStateListOf<Int>() }
    val cells = remember { HashMap<Int, Rect>() }
    val left = nine.size - out.size
    val over = left == 1
    val last = nine.indices.first { it !in out }
    val grow = remember { Animatable(0f) }
    var zoom by remember { mutableStateOf(false) }
    val z = LocalDensity.current.density
    LaunchedEffect(over) {
        if (!over) return@LaunchedEffect
        // The last one falls first, then the survivor grows from where they stood.
        delay(480)
        zoom = true
        d.sounds.buzz(20, 40, 60)
        d.fx.burst(GOLD, 2.4f, cells.getValue(last).center / z)
        grow.animateTo(1f, tween(560, easing = Out))
        d.end(listOf(nine[last] to 1) + out.reversed().mapIndexed { n, k -> nine[k] to n + 2 }, d.pics)
    }
    Table {
        Column(Modifier.fillMaxSize().padding(horizontal = 10.dp), Arrangement.spacedBy(5.dp)) {
            Ask(if (over) "And then there was one" else if (left == 2) "One has to go" else "Who leaves?", if (out.isEmpty()) "Tap someone to send them home" else "Tap a number to bring them back", Modifier.padding(bottom = 6.dp))
            for (r in 0..nine.lastIndex / 3) Row(Modifier.weight(1f).zIndex(if (out.lastOrNull()?.div(3) == r) 2f else if (out.any { it / 3 == r }) 1f else 0f), Arrangement.spacedBy(5.dp)) {
                for (k in r * 3 until r * 3 + 3) {
                    if (k > nine.lastIndex) { Box(Modifier.weight(1f)); continue }
                    val gone = out.indexOf(k)
                    val p = nine[k]
                    val fall by animateFloatAsState(if (gone >= 0) 1f else 0f, if (gone >= 0) tween(600, easing = Fall) else tween(380, easing = Out), label = "fall")
                    Box(Modifier.weight(1f).fillMaxHeight().zIndex(if (gone >= 0) 1f else 0f).onGloballyPositioned { cells[k] = it.boundsInRoot() }) {
                        Tap({
                            if (over) return@Tap
                            if (gone >= 0) { d.sounds.play("swoosh"); out.remove(k); return@Tap }
                            d.sounds.play("drop", .7f + out.size * .05f); d.sounds.buzz(20); d.fx.burst(listOf(Color.White, Color(0xFF9AA0B5)), .7f)
                            out.add(k)
                        }, Modifier.fillMaxSize().clip(RoundedCornerShape(12.dp)).background(Color(0x0DFFFFFF)), if (gone >= 0) "Bring back ${p.name}" else p.name) { if (gone >= 0) Words("${nine.size - gone}", size = 34, color = Color(0x59FFFFFF)) }
                        if (fall < 1f) Photo(p, Modifier.fillMaxSize().graphicsLayer { translationY = fall * 900 * z; rotationZ = fall * if (k % 2 == 0) -28f else 24f }.clip(RoundedCornerShape(12.dp)), 15)
                    }
                }
            }
        }
    }
    if (zoom) BoxWithConstraints(Modifier.fillMaxSize()) {
        val from = cells.getValue(last)
        val to = Rect(0f, 0f, constraints.maxWidth.toFloat(), constraints.maxHeight.toFloat())
        Box(Modifier.within { androidx.compose.ui.geometry.lerp(from, to, grow.value) }.clip(RoundedCornerShape((12 * (1 - grow.value)).dp))) { Photo(nine[last], Modifier.fillMaxSize(), 0) }
    }
}
