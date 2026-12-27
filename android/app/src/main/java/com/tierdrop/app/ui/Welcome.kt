package com.tierdrop.app.ui

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.asPaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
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
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.PointerEventPass
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalWindowInfo
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.tierdrop.app.AppModel
import com.tierdrop.app.Item
import com.tierdrop.app.Mood
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

private val FOOD = listOf(Item("Pizza", "🍕"), Item("Sushi", "🍣"), Item("Burger", "🍔"), Item("Tacos", "🌮"))
private const val HELLO = 0
private const val BEST = 1
private const val DUEL = 2
private const val BOARD = 3
private const val MORE = 4

/** Explains the app by letting people play it: three taps rank four things for real. Works without a connection. */
@Composable
fun Welcome(m: AppModel) {
    var page by rememberSaveable { mutableIntStateOf(HELLO) }
    // Best, worst, and the winner of the two in between.
    var best by rememberSaveable { mutableIntStateOf(0) }
    var worst by rememberSaveable { mutableIntStateOf(3) }
    var third by rememberSaveable { mutableIntStateOf(1) }
    var visit by remember { mutableIntStateOf(0) }
    var dusk by remember { mutableStateOf(false) }
    var touch by remember { mutableStateOf<Offset?>(null) }
    val scope = rememberCoroutineScope()
    val short = LocalWindowInfo.current.containerDpSize.height < 720.dp
    val between = FOOD.indices.filter { it != best && it != worst }
    BackHandler(page > HELLO) { page--; visit++ }

    fun next() { m.sounds.play("swoosh"); page++ }
    /** Lets the pick land before moving on, unless they went elsewhere meanwhile. */
    fun later(from: Int, visited: Int) = scope.launch { delay(1000); if (page == from && visit == visited) next() }

    val ink = page == BEST && !dusk
    LightBars(!ink)
    val safe = WindowInsets.safeDrawing.asPaddingValues()
    val pad = PaddingValues(top = safe.calculateTopPadding() + 62.dp, bottom = safe.calculateBottomPadding())
    Box(Modifier.fillMaxSize().background(C.night).pointerInput(Unit) {
        awaitPointerEventScope { while (true) awaitPointerEvent(PointerEventPass.Initial).changes.firstOrNull { it.pressed && !it.previousPressed }?.let { touch = it.position } }
    }) {
        // The page before stays underneath while the next one opens over it.
        for (p in maxOf(HELLO, page - 1)..page) key(p, visit) {
            val color = when (p) { HELLO -> C.blue; BEST -> GAME_INFO.getValue("best").color; DUEL -> GAME_INFO.getValue("duel").color; BOARD -> C.night; else -> Color(0xFF7244DB) }
            Opening(touch, p == page, color) {
                when (p) {
                    HELLO -> {
                        Rays(Color.White.copy(alpha = .12f))
                        Leaf(pad, "Show me", ::next) {
                            Box(Modifier.size(300.dp, 270.dp), Alignment.Center) {
                                FOOD.forEachIndexed { k, x ->
                                    val (left, top) = listOf(0 to 10, 200 to 0, 4 to 160, 196 to 166)[k]
                                    Sticker(x, Modifier.align(Alignment.TopStart).offset(left.dp, top.dp).size(100.dp).slam(250L + k * 110).rotate(if (k % 2 == 0) -10f else 9f))
                                }
                                Bobbing(136, Mood.Happy, crown = true)
                            }
                            Title("Hi, I'm Drip!", size = 42, color = Color.White, align = TextAlign.Center)
                            Body("Play quick little games, get your own tier list. Try it: three taps.", size = 20, color = Color.White, align = TextAlign.Center)
                        }
                    }
                    BEST -> GameStage("best", FOOD, null, pad, m.sounds::play, { if (page == BEST) dusk = it }) { (b, w) -> best = b; worst = w; later(BEST, visit) }
                    DUEL -> GameStage("duel", between.map { FOOD[it] }, null, pad, m.sounds::play, {}) { third = between[1 - it[0]]; later(DUEL, visit) }
                    BOARD -> {
                        LaunchedEffect(Unit) { delay(250); m.sounds.play("win") }
                        Confetti()
                        Leaf(pad, "What else is there?", ::next) {
                            Title("You made a tier list!", size = 34, color = C.sun, align = TextAlign.Center)
                            Body("S is the best, then A, B and so on. Real lists have more to rank, and more games.", color = Color.White, align = TextAlign.Center)
                            Box(Modifier.slam(200)) { Board(FOOD, listOf(best, between.first { it != third }, third, worst), listOf(0, 1, 2, 3), if (short) 5 else 3) }
                        }
                    }
                    else -> Leaf(pad, "Let's play", m::welcomed) {
                        Title("Now pick your fights", size = if (short) 31 else 36, color = Color.White, align = TextAlign.Center)
                        Perk("📅", "A new list every day", "Then see who agrees with you.")
                        Perk("🎉", "Better with friends", "Start a party and rank things live.")
                        Perk("🎨", "Make your own", "Rank anything, with your own pictures.")
                    }
                }
            }
        }
        val color = if (ink) C.ink else Color.White
        Box(Modifier.align(Alignment.TopCenter).widthIn(max = 720.dp).fillMaxWidth().padding(top = safe.calculateTopPadding()).padding(6.dp).height(48.dp)) {
            Row(Modifier.align(Alignment.Center).semantics { contentDescription = "Step ${page + 1} of ${MORE + 1}" }, Arrangement.spacedBy(8.dp)) {
                for (k in HELLO..MORE) Box(Modifier.size(if (k == page) 26.dp else 10.dp, 10.dp).clip(CircleShape).background(color.copy(alpha = if (k <= page) 1f else .35f)))
            }
            if (page < MORE) Link("Skip", Modifier.align(Alignment.CenterEnd), color, m::welcomed)
        }
    }
}

/** A page to read: centred, scrolls on small screens, with its button always in reach. */
@Composable
private fun Leaf(pad: PaddingValues, button: String, onNext: () -> Unit, content: @Composable ColumnScope.() -> Unit) =
    Column(Modifier.fillMaxSize().padding(pad).padding(20.dp, 0.dp, 20.dp, 16.dp), horizontalAlignment = Alignment.CenterHorizontally) {
        Box(Modifier.weight(1f), Alignment.Center) {
            Column(Modifier.widthIn(max = 480.dp).verticalScroll(rememberScrollState()).padding(vertical = 12.dp), Arrangement.spacedBy(16.dp), Alignment.CenterHorizontally, content)
        }
        Btn(button, Modifier.widthIn(max = 480.dp).fillMaxWidth(), Look.Sun, onClick = onNext)
    }

@Composable
private fun Perk(icon: String, title: String, text: String) =
    Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(26.dp)).background(Color.Black.copy(alpha = .18f)).padding(14.dp), Arrangement.spacedBy(14.dp), Alignment.CenterVertically) {
        Icon3D(icon, Modifier.size(72.dp))
        Column(Modifier.weight(1f), Arrangement.spacedBy(3.dp)) { Title(title, size = 22, color = Color.White); Body(text, size = 16, color = Color.White) }
    }
