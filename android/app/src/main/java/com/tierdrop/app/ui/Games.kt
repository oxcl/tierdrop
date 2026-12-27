package com.tierdrop.app.ui

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.gestures.drag
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.sizeIn
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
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
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.graphics.ColorMatrix
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.clipRect
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.boundsInRoot
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.ProgressBarRangeInfo
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.progressBarRangeInfo
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.setProgress
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.zIndex
import com.tierdrop.app.Item
import com.tierdrop.app.Mood
import com.tierdrop.app.engine.BLITZ_MS
import com.tierdrop.app.engine.FINAL
import com.tierdrop.app.engine.TIERS
import kotlin.math.abs
import kotlin.math.roundToInt
import kotlinx.coroutines.delay

/** [ink] marks bright stages, where the text on top has to be dark. */
class GameInfo(val name: String, val icon: String, val blurb: String, val color: Color, val ink: Boolean = false)

val GAME_INFO = mapOf(
    "duel" to GameInfo("This or That", "⚔️", "Two enter, you pick one", Color(0xFFF0474D)),
    "tug" to GameInfo("Tug of War", "🪢", "Pull the rope to show how much", Color(0xFFA9DEFF), true),
    "best" to GameInfo("Love & Lose", "💘", "Best and worst out of four", Color(0xFFFF7FB0), true),
    "slot" to GameInfo("Squeeze In", "🪜", "Fit one between three others", Color(0xFF0B8A80)),
    "tier" to GameInfo("Tier Drop", "💧", "Straight into S, A, B, C or D", Color(0xFF4146D6)),
    "king" to GameInfo("King of the Hill", "👑", "Can anyone take the crown?", Color(0xFFFF9A3D), true),
    "blitz" to GameInfo("Blitz", "⚡", "Three seconds, go with your gut", Color(0xFFFFC820), true),
    "blind" to GameInfo("Blind Rank", "🔮", "Rank five without seeing what's next", Color(0xFF7244DB)),
    FINAL to GameInfo("The Final", "🏆", "", C.night),
)

private val boing = spring<Float>(Spring.DampingRatioMediumBouncy, Spring.StiffnessMediumLow)
private val gray = ColorFilter.colorMatrix(ColorMatrix().apply { setToSaturation(.25f) })

/** [pad] keeps clear of the system bars and the progress bar. [share] is the crowd's vote for the first of two items. [onDusk] says when a bright stage turns dark. */
@Composable
fun GameStage(g: String, items: List<Item>, share: Float?, pad: PaddingValues, play: (String, Float) -> Unit, onDusk: (Boolean) -> Unit, onAnswer: (List<Int>) -> Unit) {
    val info = GAME_INFO.getValue(g)
    val haptics = LocalHapticFeedback.current
    val fx = { name: String, rate: Float -> play(name, rate); if (name != "tick") haptics.performHapticFeedback(HapticFeedbackType.Confirm) else haptics.performHapticFeedback(HapticFeedbackType.SegmentTick) }
    val text = if (info.ink) C.ink else Color.White
    val column = Modifier.fillMaxSize().padding(pad).padding(horizontal = 18.dp).padding(bottom = 14.dp)
    Box(Modifier.fillMaxSize(), Alignment.TopCenter) {
        when (g) {
            "tug" -> Tug(items, pad, fx, onAnswer)
            "king" -> King(items, pad, fx, onAnswer)
            "blitz" -> Blitz(items, share, pad, fx, onAnswer)
            "best" -> Best(items, column, fx, onDusk, onAnswer)
            "duel" -> Duel(items, "Which one wins?", "✅", info.color, Color(0xFF2F7DF6), text, share, pad, fx, onAnswer)
            FINAL -> Duel(items, "For the crown", "👑", info.color, Color(0xFF2C3278), text, null, pad, fx, onAnswer)
            else -> {
                if (g == "blind") Canvas(Modifier.fillMaxSize()) {
                    val beam = Path().apply { moveTo(size.width * .4f, 0f); lineTo(size.width * .6f, 0f); lineTo(size.width * 1.05f, size.height * .42f); lineTo(size.width * -.05f, size.height * .42f); close() }
                    drawPath(beam, Brush.verticalGradient(listOf(Color(0x60FFF6C8), Color(0x00FFF6C8)), endY = size.height * .42f))
                }
                Column(column.widthIn(max = 620.dp), Arrangement.spacedBy(10.dp), Alignment.CenterHorizontally) {
                    when (g) { "slot" -> Slot(items, fx, onAnswer); "tier" -> Tier(items, fx, onAnswer); else -> Blind(items, fx, onAnswer) }
                }
            }
        }
    }
}

/** Names the game the first time it turns up. */
@Composable
fun Intro(g: String, onDone: () -> Unit) {
    val info = GAME_INFO.getValue(g)
    val text = if (info.ink) C.ink else Color.White
    LaunchedEffect(Unit) { delay(1500); onDone() }
    Column(Modifier.fillMaxSize().clickable(remember { MutableInteractionSource() }, null, onClick = onDone).testTag("intro").padding(24.dp), Arrangement.spacedBy(8.dp, Alignment.CenterVertically), Alignment.CenterHorizontally) {
        Icon3D(info.icon, Modifier.size(200.dp).slam(100))
        Title(info.name, Modifier.slam(220).rotate(-3f), 54, text, TextAlign.Center)
        Body(info.blurb, size = 21, color = text, align = TextAlign.Center)
    }
}

/** Lands with a thump. */
@Composable
fun Modifier.slam(wait: Long = 0, from: Float = 1.7f): Modifier {
    val s = remember { Animatable(0f) }
    LaunchedEffect(Unit) { delay(wait); s.animateTo(1f, spring(Spring.DampingRatioMediumBouncy, Spring.StiffnessMedium)) }
    return graphicsLayer { val z = from + (1 - from) * s.value; scaleX = z; scaleY = z; alpha = (s.value * 3).coerceIn(0f, 1f) }
}

/** A lazy sway, so that nothing on a stage sits dead still. */
@Composable
private fun Modifier.sway(offset: Int = 0): Modifier {
    val t by rememberInfiniteTransition(label = "sway").animateFloat(-1f, 1f, infiniteRepeatable(tween(1800 + offset, easing = FastOutSlowInEasing), RepeatMode.Reverse), label = "t")
    return graphicsLayer { rotationZ = t * 2.5f; translationY = -abs(t) * 5.dp.toPx() }
}

/** A tappable thing that squashes under the finger. */
@Composable
private fun Modifier.press(enabled: Boolean, tag: String, onClick: () -> Unit): Modifier {
    val touch = remember { MutableInteractionSource() }
    val down by touch.collectIsPressedAsState()
    val s by animateFloatAsState(if (down) .92f else 1f, boing, label = "press")
    return clickable(touch, null, enabled, role = Role.Button, onClick = onClick).testTag(tag).scale(s)
}

@Composable
private fun Head(text: String, color: Color = Color.White, modifier: Modifier = Modifier) = Title(text, modifier, 30, color, TextAlign.Center)

private typealias Fx = (String, Float) -> Unit

// --- two items --------------------------------------------------------------------------------

/** Two halves of the screen. After a pick the split moves to show the crowd, or simply backs the winner. */
@Composable
private fun Split(items: List<Item>, title: String, a: Color, b: Color, text: Color, share: Float?, won: Int?, mark: String, pad: PaddingValues, onPick: (Int) -> Unit, badge: @Composable BoxScope.() -> Unit) = BoxWithConstraints(Modifier.fillMaxSize()) {
    val settled = won != null && won >= 0
    val split by animateFloatAsState(if (!settled) .5f else if (share != null) .35f + share * .3f else if (won == 0) .62f else .38f, boing, label = "split")
    val wide = maxWidth > maxHeight
    val top = pad.calculateTopPadding()
    Canvas(Modifier.fillMaxSize()) {
        drawRect(a)
        val lean = if (wide) size.width * .04f else size.height * .045f
        drawPath(Path().apply {
            if (wide) { moveTo(size.width * split + lean, 0f); lineTo(size.width, 0f); lineTo(size.width, size.height); lineTo(size.width * split - lean, size.height) }
            else { moveTo(0f, size.height * split + lean); lineTo(size.width, size.height * split - lean); lineTo(size.width, size.height); lineTo(0f, size.height) }
            close()
        }, b)
        if (a == C.night) stars()
    }
    items.forEachIndexed { k, x ->
        val part = if (k == 0) split else 1 - split
        val lost = won != null && won != k
        val size by animateFloatAsState(if (won == k) 1.06f else if (lost) .84f else 1f, boing, label = "size")
        Box(
            Modifier.align(if (k == 0) Alignment.TopStart else Alignment.BottomEnd).then(if (wide) Modifier.fillMaxHeight().width(maxWidth * part) else Modifier.fillMaxWidth().height(maxHeight * part))
                .press(won == null, "pick$k") { onPick(k) }
                .padding(top = if (wide || k == 0) top + (if (settled) 4.dp else 46.dp) else 44.dp, bottom = if (wide || k == 1) pad.calculateBottomPadding() + (if (settled) 92.dp else 22.dp) else 44.dp),
            Alignment.Center,
        ) {
            val pic = Modifier.sway(k * 260)
            if (settled && share != null) Row(Modifier.scale(size).padding(horizontal = 16.dp), Arrangement.spacedBy(14.dp), Alignment.CenterVertically) {
                Sticker(x, Modifier.sizeIn(maxWidth = 170.dp, maxHeight = 170.dp).weight(1f, false).alpha(if (lost) .7f else 1f), if (lost) gray else null)
                Column(Modifier.weight(1f, false), Arrangement.spacedBy(6.dp)) {
                    Tag(x.name)
                    Title("${(100 * (if (k == 0) share else 1 - share)).roundToInt()}%", Modifier.slam(300), 58, text)
                }
            } else Column(Modifier.scale(size).alpha(if (lost) .65f else 1f), Arrangement.spacedBy(2.dp), Alignment.CenterHorizontally) {
                Box(Modifier.weight(1f, false).sizeIn(maxWidth = 280.dp, maxHeight = 280.dp).aspectRatio(1f, matchHeightConstraintsFirst = true)) {
                    Sticker(x, pic, if (lost) gray else null)
                    if (won == k) Icon3D(mark, Modifier.align(Alignment.TopEnd).size(84.dp).slam())
                }
                Tag(x.name)
            }
        }
    }
    Head(title, text, Modifier.align(Alignment.TopCenter).padding(top = top).alpha(if (settled) 0f else 1f))
    if (!settled) Box(Modifier.offset(if (wide) maxWidth * split - 42.dp else maxWidth / 2 - 42.dp, if (wide) maxHeight * .52f - 42.dp else maxHeight * split - 42.dp).size(84.dp).rotate(-6f).clip(CircleShape).background(Color.White).padding(5.dp).clip(CircleShape).background(if (a == C.night) C.sun else C.ink), Alignment.Center, content = badge)
}

private fun DrawScope.stars() {
    for (k in 0 until 60) drawCircle(if (k % 5 == 0) C.sun else Color.White, (1 + k % 3).dp.toPx() * .6f, Offset(size.width * ((k * 73 % 97) / 97f), size.height * ((k * 41 % 89) / 89f)), alpha = .5f)
}

@Composable
private fun Duel(items: List<Item>, title: String, mark: String, a: Color, b: Color, text: Color, share: Float?, pad: PaddingValues, fx: Fx, onAnswer: (List<Int>) -> Unit) {
    var won by remember { mutableStateOf<Int?>(null) }
    Split(items, title, a, b, text, share, won, mark, pad, { if (won == null) { won = it; fx("pick", 1f); onAnswer(listOf(it)) } }) {
        Title("VS", size = 30, color = if (a == C.night) C.ink else Color.White)
    }
}

@Composable
private fun Blitz(items: List<Item>, share: Float?, pad: PaddingValues, fx: Fx, onAnswer: (List<Int>) -> Unit) {
    var won by remember { mutableStateOf<Int?>(null) }
    var left by remember { mutableIntStateOf(3) }
    val fuse = remember { Animatable(1f) }
    val start = remember { System.nanoTime() }
    val finish = { k: Int ->
        if (won == null) {
            won = k
            if (k >= 0) fx("pick", 1.15f)
            onAnswer(listOf(k, ((System.nanoTime() - start) / 1_000_000).toInt().coerceIn(0, 60_000)))
        }
    }
    LaunchedEffect(Unit) {
        // Timed by the clock, not the animation: the fuse finishes instantly when animations are turned off.
        for (s in 3 downTo 1) {
            if (won != null) return@LaunchedEffect
            left = s
            fx("tick", 1.75f - s * .25f)
            delay(BLITZ_MS / 3L)
        }
        finish(-1)
    }
    LaunchedEffect(won) { if (won == null) fuse.animateTo(0f, tween(BLITZ_MS, easing = LinearEasing)) else fuse.stop() }
    Split(items, "Quick! Which one?", GAME_INFO.getValue("blitz").color, Color(0xFFFF8A1F), C.ink, share, won, "⚡", pad, finish) {
        Canvas(Modifier.fillMaxSize().padding(5.dp)) { drawArc(Color(0xFFFF5A5F), -90f, 360 * fuse.value, false, style = Stroke(8.dp.toPx(), cap = StrokeCap.Round)) }
        key(left) { Title(if (won == -1) "0" else "$left", Modifier.slam(), 36, Color.White) }
    }
}

@Composable
private fun Tug(items: List<Item>, pad: PaddingValues, fx: Fx, onAnswer: (List<Int>) -> Unit) = Box(Modifier.fillMaxSize()) {
    var v by remember { mutableFloatStateOf(0f) }
    var done by remember { mutableStateOf(false) }
    val winner = items[if (v < 0) 0 else 1].name
    val even = abs(v) < 8
    val words = if (even) "Dead even" else if (abs(v) < 35) "By a hair" else if (abs(v) < 75) "For sure" else "No contest!"
    LaunchedEffect((v / 12).toInt()) { if (v != 0f) fx("tick", .8f + abs(v) / 130) }
    Canvas(Modifier.fillMaxSize()) {
        for ((x, y, z) in listOf(Triple(.16f, .2f, 1f), Triple(.82f, .27f, .8f))) for (d in -1..1) drawCircle(Color.White, (if (d == 0) 24 else 16).dp.toPx() * z, Offset(size.width * x + d * 24.dp.toPx() * z, size.height * y + abs(d) * 7.dp.toPx() * z), alpha = .75f)
        val hill = Size(size.width * 1.6f, size.height * 1.2f)
        drawOval(Color(0xFF7BDC8F), Offset(size.width * -.3f, size.height * .54f), hill)
        drawOval(Color(0xFF4CBF6B), Offset(size.width * -.3f, size.height * .54f + 13.dp.toPx()), hill)
    }
    Column(Modifier.align(Alignment.TopCenter).padding(top = pad.calculateTopPadding()).fillMaxSize().widthIn(max = 700.dp).padding(horizontal = 14.dp), horizontalAlignment = Alignment.CenterHorizontally) {
        Head("Pull your favourite", C.ink)
        BoxWithConstraints(
            Modifier.weight(1f).fillMaxWidth()
                .semantics {
                    contentDescription = "${items[0].name} or ${items[1].name}"
                    stateDescription = if (even) words else "$winner, $words"
                    progressBarRangeInfo = ProgressBarRangeInfo(v, -100f..100f, 19)
                    setProgress { v = it.coerceIn(-100f, 100f); true }
                }
                .pointerInput(done) {
                    if (done) return@pointerInput
                    val at = { x: Float -> v = ((x / size.width - .5f) / .36f * 100).coerceIn(-100f, 100f) }
                    awaitEachGesture {
                        val down = awaitFirstDown()
                        at(down.position.x)
                        drag(down.id) { it.consume(); at(it.position.x) }
                    }
                },
        ) {
            val w = maxWidth
            Column(Modifier.align(Alignment.TopCenter).padding(top = 14.dp), Arrangement.spacedBy(12.dp), Alignment.CenterHorizontally) {
                Box(Modifier.clip(RoundedCornerShape(20.dp)).background(Color.White).padding(18.dp, 9.dp)) { Title(if (even) words else "$winner.\n$words", size = 21, color = C.ink, align = TextAlign.Center) }
                Drip(82.dp, if (even) Mood.Smug else if (abs(v) > 74) Mood.Wow else Mood.Happy, look = v / 100)
            }
            Canvas(Modifier.align(Alignment.BottomCenter).padding(bottom = maxHeight * .1f).size(w * .3f, 46.dp)) { drawOval(Color(0xFF5C3819)); drawOval(Color(0xFF7A4E2B), Offset(0f, 9.dp.toPx()), Size(size.width, size.height - 9.dp.toPx())) }
            val ground = maxHeight * .27f
            Canvas(Modifier.align(Alignment.BottomCenter).padding(bottom = ground).fillMaxWidth().height(16.dp).clip(CircleShape).background(Color(0xFFE6B877))) {
                clipRect { var x = (v / 100 * 60.dp.toPx()) % 17.dp.toPx() - 17.dp.toPx(); while (x < size.width + 20.dp.toPx()) { drawLine(Color(0xFFB9823F), Offset(x, size.height), Offset(x + 7.dp.toPx(), 0f), 5.dp.toPx()); x += 17.dp.toPx() } }
            }
            items.forEachIndexed { k, x ->
                val pull = (if (k == 0) -v else v) / 100
                Column(
                    Modifier.align(if (k == 0) Alignment.BottomStart else Alignment.BottomEnd).padding(bottom = ground - 8.dp).width(minOf(w * .43f, maxHeight * .4f)).graphicsLayer {
                        transformOrigin = TransformOrigin(.5f, 1f)
                        val z = 1 + pull * .2f
                        scaleX = z; scaleY = z
                        rotationZ = pull * (if (k == 0) -5f else 5f)
                        // The winner grows inwards, so a long name stays on screen.
                        translationX = maxOf(pull * .17f, -pull * .22f) * size.width * (if (k == 0) 1 else -1)
                    }, Arrangement.spacedBy(4.dp), Alignment.CenterHorizontally,
                ) { Tag(x.name, size = 18); Sticker(x) }
            }
            Box(Modifier.align(Alignment.BottomStart).padding(bottom = ground - 25.dp).offset(w * (.5f + v / 100 * .36f) - 33.dp).size(66.dp).clip(CircleShape).background(C.ink).padding(5.dp).clip(CircleShape).background(Color.White), Alignment.Center) {
                Canvas(Modifier.size(34.dp, 18.dp)) {
                    for (s in listOf(0f, size.width)) { val d = if (s == 0f) 1 else -1; for (y in listOf(0f, size.height)) drawLine(C.ink, Offset(s, size.height / 2), Offset(s + d * size.height * .5f, y), 5.dp.toPx(), StrokeCap.Round) }
                }
            }
        }
        Btn(if (even) "Call it even" else "Lock it in", Modifier.fillMaxWidth().alpha(if (done) 0f else 1f).padding(bottom = pad.calculateBottomPadding() + 16.dp), Look.Sun, !done) { done = true; fx("pick", 1f); onAnswer(listOf(v.roundToInt())) }
    }
}

// --- four items -------------------------------------------------------------------------------

@Composable
private fun King(items: List<Item>, pad: PaddingValues, fx: Fx, onAnswer: (List<Int>) -> Unit) = BoxWithConstraints(Modifier.fillMaxSize()) {
    var champ by remember { mutableIntStateOf(0) }
    val picks = remember { mutableStateListOf<Int>() }
    val step = minOf(picks.size + 1, 3)
    val over = picks.size == 3
    val wide = maxWidth > maxHeight
    val pick = { took: Int ->
        if (!over) {
            if (took == 1) champ = step
            picks.add(took)
            fx(if (took == 1) "drop" else "pick", 1f)
            if (picks.size == 3) onAnswer(picks.toList())
        }
    }
    Canvas(Modifier.fillMaxSize()) {
        val sun = Offset(size.width / 2, size.height * .27f)
        for ((r, a) in listOf(.42f to .25f, .31f to .4f)) drawCircle(Color(0xFFFFB959), size.minDimension * r, sun, a)
        drawCircle(Color(0xFFFFD166), size.minDimension * .22f, sun)
        val hill = Size(size.width * 1.7f, size.height * 1.1f)
        drawOval(Color(0xFF6FD182), Offset(size.width * -.35f, size.height * .47f), hill)
        drawOval(Color(0xFF3FA85C), Offset(size.width * -.35f, size.height * .47f + 15.dp.toPx()), hill)
    }
    val h = maxHeight
    val top = pad.calculateTopPadding()
    val y by animateDpAsState(if (over) h * .3f else top + 78.dp, spring(Spring.DampingRatioMediumBouncy, Spring.StiffnessMediumLow), label = "y")
    val grow by animateFloatAsState(if (over) 1.25f else 1f, boing, label = "grow")
    val side = minOf(maxWidth * .6f, if (wide) h * .42f else h * .27f)
    key(champ) {
        val climb = remember { Animatable(if (champ == 0) 0f else 1f) }
        LaunchedEffect(Unit) { climb.animateTo(0f, boing) }
        Column(
            Modifier.align(Alignment.TopCenter).offset(if (wide && !over) maxWidth * -.2f else 0.dp, y + h * .42f * climb.value).scale(grow).press(!over, "pick0") { pick(0) }.semantics { contentDescription = "${items[champ].name}, the champion" },
            Arrangement.spacedBy(2.dp), Alignment.CenterHorizontally,
        ) {
            Box(contentAlignment = Alignment.TopCenter) { Sticker(items[champ], Modifier.size(side)); Icon3D("👑", Modifier.offset(y = side * -.2f).size(side * .42f)) }
            Tag(items[champ].name)
        }
    }
    if (!over) key(step) {
        Column(
            Modifier.align(Alignment.BottomCenter).offset(if (wide) maxWidth * .22f else 0.dp).padding(bottom = pad.calculateBottomPadding() + 56.dp).slam(from = .4f).press(true, "pick1") { pick(1) }.semantics { contentDescription = "${items[step].name}, the challenger" },
            Arrangement.spacedBy(2.dp), Alignment.CenterHorizontally,
        ) { Sticker(items[step], Modifier.size(side).sway()); Tag(items[step].name) }
    }
    Head(if (over) "The hill belongs to ${items[champ].name}!" else "Who holds the hill?", C.ink, Modifier.align(Alignment.TopCenter).padding(top = top, start = 18.dp, end = 18.dp))
    Row(Modifier.align(Alignment.BottomCenter).padding(bottom = pad.calculateBottomPadding() + 20.dp).semantics { contentDescription = "Challenger $step of 3" }, Arrangement.spacedBy(10.dp)) {
        for (k in 0..2) Box(Modifier.size(14.dp).clip(CircleShape).background(if (k < picks.size) C.sun else if (k == picks.size) Color.White else Color.Black.copy(alpha = .25f)))
    }
}

@Composable
private fun Best(items: List<Item>, column: Modifier, fx: Fx, onDusk: (Boolean) -> Unit, onAnswer: (List<Int>) -> Unit) {
    var best by remember { mutableStateOf<Int?>(null) }
    var worst by remember { mutableStateOf<Int?>(null) }
    LaunchedEffect(best == null) { onDusk(best != null) }
    val sky by animateColorAsState(if (best == null) GAME_INFO.getValue("best").color else Color(0xFF4E5678), tween(450), label = "sky")
    BoxWithConstraints(Modifier.fillMaxSize().background(sky), Alignment.TopCenter) {
        val rows = if (maxWidth > maxHeight) listOf(0..3) else listOf(0..1, 2..3)
        Column(column, Arrangement.spacedBy(10.dp), Alignment.CenterHorizontally) {
            Head(if (best == null) "Tap the one you love" else "Now lose one", if (best == null) C.ink else Color.White)
            for (row in rows) Row(Modifier.weight(1f), Arrangement.spacedBy(8.dp)) {
                for (k in row) {
                    val z by animateFloatAsState(if (best == k) 1.08f else if (worst == k) .7f else 1f, boing, label = "z")
                    val fall by animateFloatAsState(if (worst == k) 1f else 0f, tween(400), label = "fall")
                    Box(Modifier.weight(1f).fillMaxHeight().press(worst == null, "pick$k") {
                        val b = best
                        when {
                            worst != null -> {}
                            b == null -> { best = k; fx("pick", 1f) }
                            b == k -> { best = null; fx("tap", 1f) }
                            else -> { worst = k; fx("drop", .8f); onAnswer(listOf(b, k)) }
                        }
                    }.graphicsLayer { scaleX = z; scaleY = z; rotationZ = fall * 14; translationY = fall * size.height * .2f; alpha = 1 - fall * .5f }, Alignment.Center) {
                        Column(horizontalAlignment = Alignment.CenterHorizontally) {
                            Sticker(items[k], Modifier.weight(1f, false).sizeIn(maxWidth = 260.dp, maxHeight = 260.dp).rotate(if (k % 2 == 0) -4f else 5f), if (worst == k) gray else null)
                            Tag(items[k].name, size = 18)
                        }
                        if (best == k) Icon3D("💘", Modifier.align(Alignment.TopEnd).size(76.dp).slam())
                    }
                }
            }
        }
    }
}

// --- dragging into place -----------------------------------------------------------------------

/** Lets the subject be dragged onto any numbered target. Tapping the target works too. */
private class Drag {
    val spots = HashMap<Int, Rect>()
    var over by mutableStateOf<Int?>(null)
    var by by mutableStateOf(Offset.Zero)
    fun target(k: Int) = Modifier.onGloballyPositioned { spots[k] = it.boundsInRoot() }
}

@Composable
private fun Subject(item: Item?, drag: Drag, fx: Fx, note: String? = null, onDrop: (Int) -> Unit) = Row(Modifier.fillMaxWidth().height(150.dp).zIndex(2f), Arrangement.spacedBy(8.dp, Alignment.CenterHorizontally), Alignment.CenterVertically) {
    if (item == null) return@Row
    var home by remember { mutableStateOf(Rect.Zero) }
    val drop by rememberUpdatedState(onDrop)
    val held = drag.by != Offset.Zero
    Box(
        Modifier.size(150.dp).testTag("subject").onGloballyPositioned { home = it.boundsInRoot() }
            .pointerInput(item) {
                var at = Offset.Zero
                detectDragGestures(
                    onDragStart = { at = it },
                    onDragEnd = { val k = drag.over; drag.over = null; drag.by = Offset.Zero; if (k != null) drop(k) },
                    onDragCancel = { drag.over = null; drag.by = Offset.Zero },
                ) { change, d ->
                    change.consume()
                    drag.by += d
                    val finger = home.topLeft + at + drag.by
                    val now = drag.spots.entries.find { it.value.contains(finger) }?.key
                    if (now != drag.over) { drag.over = now; if (now != null) fx("tick", 1f) }
                }
            }
            .graphicsLayer { translationX = drag.by.x; translationY = drag.by.y; if (held) { scaleX = .8f; scaleY = .8f; rotationZ = -6f } },
    ) { key(item) { Sticker(item, Modifier.slam().then(if (held) Modifier else Modifier.sway())) } }
    Column(Modifier.weight(1f, false), Arrangement.spacedBy(8.dp)) {
        Tag(item.name, size = 25)
        if (note != null) Body(note, Modifier.padding(start = 10.dp), 16, Color.White)
    }
}

private fun Modifier.dashed(on: Boolean) = drawBehind {
    val s = 3.dp.toPx()
    if (on) drawRoundRect(Color.White.copy(alpha = .25f), cornerRadius = CornerRadius(16.dp.toPx()))
    drawRoundRect(Color.White.copy(alpha = if (on) 1f else .65f), Offset(s / 2, s / 2), Size(size.width - s, size.height - s), CornerRadius(15.dp.toPx()), Stroke(s, pathEffect = PathEffect.dashPathEffect(floatArrayOf(s * 3, s * 2))))
}

@Composable
private fun ColumnScope.Rung(item: Item, number: Int? = null, mine: Boolean = false) =
    Row(Modifier.weight(1f).fillMaxWidth().then(if (mine) Modifier.slam(from = 1.25f) else Modifier).clip(RoundedCornerShape(16.dp)).background(if (mine) C.sun else Color.White).padding(horizontal = 14.dp), Arrangement.spacedBy(12.dp), Alignment.CenterVertically) {
        if (number != null) Title("$number", Modifier.width(34.dp), 34, C.ink)
        Sticker(item, Modifier.sizeIn(maxHeight = 80.dp).fillMaxHeight())
        Body(item.name, size = 19, color = C.ink, bold = true, maxLines = 2)
    }

@Composable
private fun ColumnScope.Slot(items: List<Item>, fx: Fx, onAnswer: (List<Int>) -> Unit) {
    var gap by remember { mutableStateOf<Int?>(null) }
    val drag = remember { Drag() }
    val ladder = items.drop(1)
    val put = { k: Int -> if (gap == null) { gap = k; fx("drop", 1f); onAnswer(listOf(k)) } }
    Head("Squeeze it in")
    Subject(items[0].takeIf { gap == null }, drag, fx, onDrop = put)
    Box(Modifier.weight(1f).fillMaxWidth()) {
        for (side in listOf(Alignment.CenterStart, Alignment.CenterEnd)) Box(Modifier.align(side).fillMaxHeight().width(14.dp).clip(CircleShape).background(Color(0xFFFFD08A)))
        Column(Modifier.fillMaxSize().padding(horizontal = 20.dp), Arrangement.spacedBy(7.dp)) {
            for (k in 0..3) {
                if (gap == k) Rung(items[0], mine = true)
                else Box(
                    drag.target(k).weight(if (drag.over == k) 1.6f else 1f).fillMaxWidth().alpha(if (gap == null) 1f else .3f).clip(RoundedCornerShape(16.dp)).clickable(gap == null, role = Role.Button) { put(k) }.dashed(drag.over == k)
                        .semantics { contentDescription = when (k) { 0 -> "Better than ${ladder[0].name}"; 3 -> "Worse than ${ladder[2].name}"; else -> "Between ${ladder[k - 1].name} and ${ladder[k].name}" } },
                    Alignment.Center,
                ) { Title(when (k) { 0 -> "Best of the lot"; 3 -> "Worst of the lot"; else -> "Here" }, size = 18, color = Color.White) }
                if (k < 3) Rung(ladder[k])
            }
        }
    }
}

@Composable
private fun ColumnScope.Tier(items: List<Item>, fx: Fx, onAnswer: (List<Int>) -> Unit) {
    var t by remember { mutableStateOf<Int?>(null) }
    val drag = remember { Drag() }
    val put = { k: Int -> if (t == null) { t = k; fx("drop", 1.2f - k * .12f); onAnswer(listOf(k)) } }
    Head("Go with your gut")
    Subject(items[0].takeIf { t == null }, drag, fx, onDrop = put)
    TIERS.forEachIndexed { k, name ->
        val on = drag.over == k || t == k
        val z by animateFloatAsState(if (on) 1.03f else 1f, boing, label = "z")
        Row(
            drag.target(k).weight(1f).fillMaxWidth().scale(z).alpha(if (t == null || t == k) 1f else .45f).clip(RoundedCornerShape(20.dp)).background(Color.White.copy(alpha = if (on) .36f else .15f)).clickable(t == null, role = Role.Button) { put(k) },
            Arrangement.spacedBy(16.dp), Alignment.CenterVertically,
        ) {
            Box(Modifier.width(84.dp).fillMaxHeight().background(C.tiers[k]), Alignment.Center) { Title(name, size = 38, color = C.ink) }
            Body(listOf("Legendary", "Great", "Fine", "Meh", "Nope")[k], Modifier.weight(1f), 21, Color.White, true)
            if (t == k) Sticker(items[0], Modifier.padding(end = 12.dp).fillMaxHeight().slam())
        }
    }
}

@Composable
private fun ColumnScope.Blind(items: List<Item>, fx: Fx, onAnswer: (List<Int>) -> Unit) {
    val slots = remember { mutableStateListOf<Int>() }
    val drag = remember { Drag() }
    val at = slots.size
    val put = { s: Int -> if (slots.size < 5 && s !in slots) { slots.add(s); drag.spots.remove(s); fx("drop", 1.2f - s * .08f); if (slots.size == 5) onAnswer(slots.toList()) } }
    Head(if (at < 5) "Place it. No take-backs" else "Locked in!")
    Subject(items.getOrNull(at), drag, fx, if (at == 4) "Last one" else "${4 - at} more to come", put)
    for (s in 0..4) {
        val k = slots.indexOf(s)
        if (k >= 0) Rung(items[k], s + 1)
        else Row(
            drag.target(s).weight(1f).fillMaxWidth().clip(RoundedCornerShape(16.dp)).clickable(role = Role.Button) { put(s) }.dashed(drag.over == s).semantics { contentDescription = "Put it at number ${s + 1}" }.padding(horizontal = 14.dp),
            Arrangement.spacedBy(12.dp), Alignment.CenterVertically,
        ) {
            Title("${s + 1}", Modifier.width(34.dp), 34, Color.White)
            Body(when (s) { 0 -> "The best"; 4 -> "The worst"; else -> "" }, size = 19, color = Color.White, bold = true)
        }
    }
}
