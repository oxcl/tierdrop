package com.tierdrop.app.ui

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.PointerEventType
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import coil3.compose.AsyncImage
import com.tierdrop.app.AppModel
import com.tierdrop.app.BuildConfig
import com.tierdrop.app.PhotoSet
import com.tierdrop.app.Screen
import kotlin.math.max
import kotlin.math.min
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.serialization.Serializable
import okhttp3.WebSocket

/** What the website says about the rope. See web/worker/tug.ts, which decides everything. */
@Serializable
private data class Rope(val phase: String, val set: String, val pair: List<Int>, val count: Int, val score: List<Int>, val crowd: List<Int>, val pull: Float, val step: Float, val you: Int, val seen: Int)

/** Two sides, any number of phones. Yours is always the bottom half. */
@Composable
fun Tug(m: AppModel, s: Screen.Tug, fx: Fx) {
    var rope by remember { mutableStateOf<Rope?>(null) }
    var line by remember { mutableStateOf("open") }
    var tries by remember { mutableIntStateOf(0) }
    var set by remember { mutableStateOf<PhotoSet?>(null) }
    var made by remember { mutableIntStateOf(0) }
    var topic by remember { mutableStateOf(s.set) }
    val ws = remember { arrayOfNulls<WebSocket>(1) }
    val scope = rememberCoroutineScope()
    val context = LocalContext.current
    val view = LocalView.current
    DisposableEffect(Unit) { view.keepScreenOn = true; onDispose { view.keepScreenOn = false } }
    DisposableEffect(tries) {
        var here = true
        made = 0
        ws[0] = m.api.rope(s.code, topic) { text, code -> scope.launch(Dispatchers.Main) {
            if (!here) return@launch
            if (text != null) { rope = m.api.json.decodeFromString<Rope>(text).also { topic = it.set }; line = "open"; return@launch }
            here = false
            if (code == 4000) { line = "idle"; return@launch }
            line = "lost"
            delay(1200)
            tries++
        } }
        onDispose { here = false; ws[0]?.close(1000, null) }
    }
    LaunchedEffect(tries) {
        var sent = 0
        while (true) { delay(50); val now = made; if (now > sent && ws[0]?.send("""{"tap":${now - sent}}""") == true) sent = now }
    }
    // Tries again when the connection does.
    LaunchedEffect(rope?.set, tries) { rope?.set?.let { id -> if (set?.id != id) runCatching { set = m.ours.find { it.id == id } ?: m.api.set(id) } } }
    Warm(set)
    val r = rope
    val phase = r?.phase
    LaunchedEffect(phase, r?.count) { if (phase == "count") m.sounds.play("tick") }
    LaunchedEffect(phase) {
        if (r == null) return@LaunchedEffect
        val ours = (r.pull > 0) == (r.you == 0)
        if (phase == "won") { m.sounds.play(if (ours) "hot" else "drop"); m.sounds.buzz(30, 40, 60); if (ours) fx.burst(GOLD, 3f, fx.middle) }
        if (phase == "over" && r.score[r.you] > r.score[1 - r.you]) { m.sounds.play("win"); fx.party() }
    }
    fun go() { m.sounds.play("swoosh"); ws[0]?.send("""{"go":1}""") }

    Box(Modifier.fillMaxSize()) {
        val pics = set?.takeIf { it.id == r?.set }?.pics
        if (line == "idle") Middle { Words("Still there?", size = 38); Words("The rope got tired of waiting.", color = C.faint); Btn("Grab it again") { line = "open"; tries++ } }
        else if (r == null || pics == null) Middle { Words(if (line == "lost") "No connection" else "Getting the rope…", size = 30, align = TextAlign.Center) }
        else if (phase == "lobby") Middle {
            val all = r.crowd.sum()
            val link = "${BuildConfig.BASE_URL}/t/${s.code}"
            Words("Tug of war", size = 38)
            Words("Everyone on their own phone. Scan this or open the link.", color = C.faint, align = TextAlign.Center)
            AsyncImage("${BuildConfig.BASE_URL}/tug/${s.code}/qr", "QR code that opens this game", Modifier.size(210.dp).clip(RoundedCornerShape(16.dp)).background(Color.White))
            Btn("Send the link", Modifier.fillMaxWidth(), quiet = true) { send(context, "Grab the rope! $link") }
            Btn(if (all < 2) "Waiting for someone…" else if (all == 2) "Start, 1 on 1" else "Start, ${r.crowd.max()} on ${r.crowd.min()}", Modifier.fillMaxWidth(), enabled = all > 1) { go() }
        }
        else if (phase == "over") Winner(pics[r.pair[if (r.pull > 0) 0 else 1]], "${if (r.score[r.you] > r.score[1 - r.you]) "You won" else "You lost"} ${r.score[r.you]}–${r.score[1 - r.you]}") {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) { Btn("Rematch", Modifier.weight(1f)) { go() }; Btn("Other games", Modifier.weight(1f), quiet = true) { m.games(set!!) } }
        }
        else Field(m, r, pics, made, line == "lost", fx) { made++ }
        Bar("Tug of war", m::back)
    }
}

@Composable
private fun Middle(content: @Composable () -> Unit) = Box(Modifier.fillMaxSize().padding(24.dp), Alignment.Center) { Column(Modifier.widthIn(max = 420.dp), Arrangement.spacedBy(14.dp), Alignment.CenterHorizontally) { content() } }

@Composable
private fun Field(m: AppModel, r: Rope, pics: List<com.tierdrop.app.Pic>, made: Int, lost: Boolean, fx: Fx, tap: () -> Unit) {
    val scope = rememberCoroutineScope()
    val pulling = r.phase == "pull"
    // Taps that are still on their way already show on this phone.
    val ours = max(-100f, min(100f, r.pull * (if (r.you == 0) 1 else -1) + if (pulling) (made - r.seen) * r.step else 0f))
    val share by animateFloatAsState(.5f + ours * .0042f, tween(110), label = "rope")
    val bump = remember { Animatable(0f) }
    val hit by rememberUpdatedState {
        if (pulling) {
            m.sounds.play("tap", .9f + ours / 250)
            fx.burst(listOf(Color.White, C.gold), .35f)
            scope.launch { bump.snapTo(1f); bump.animateTo(0f, tween(120)) }
            tap()
        }
    }
    Box(Modifier.fillMaxSize().semantics { contentDescription = "Pull" }.pointerInput(Unit) {
        // Every finger that comes down counts, also while others are still on the glass.
        awaitEachGesture { do { val e = awaitPointerEvent(); if (e.type == PointerEventType.Press) hit() } while (e.changes.any { it.pressed }) }
    }) {
        Column(Modifier.fillMaxSize(), Arrangement.spacedBy(3.dp)) {
            for (k in 0..1) {
                val side = if (k == 1) r.you else 1 - r.you
                val won = r.phase == "won" && (r.pull > 0) == (side == 0)
                Box(Modifier.weight((if (k == 1) share else 1 - share).coerceAtLeast(.02f)).fillMaxWidth().graphicsLayer { if (k == 1) { val z = 1 + bump.value * .025f; scaleX = z; scaleY = z } }.clipToBounds()) {
                    Photo(pics[r.pair[side]], Modifier.fillMaxSize(), 24)
                    val text = when { lost -> if (k == 1) "Reconnecting…" else ""; r.phase == "won" -> if (won) "Won!" else ""; k == 0 -> "Them · ${r.score[side]}"; pulling -> "TAP TAP TAP"; else -> "You · ${r.score[side]}" }
                    if (text.isNotEmpty()) Pill(text, Modifier.align(Alignment.TopCenter).then(if (k == 0) Modifier.statusBarsPadding().padding(top = 46.dp) else Modifier.padding(top = 14.dp)), if (won || (k == 1 && pulling)) C.gold else C.shade, if (won) 24 else 16)
                }
            }
        }
        if (r.phase == "count") key(r.count) { Words("${r.count}", Modifier.align(Alignment.Center).pops(from = 2.4f), 130, C.gold) }
    }
}
