package com.zuzupick.app.ui

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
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
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.compose.ui.zIndex
import com.zuzupick.app.ASKS
import com.zuzupick.app.Game
import com.zuzupick.app.Mark
import com.zuzupick.app.Pic
import com.zuzupick.app.WHEEL
import com.zuzupick.app.askFrom
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

@Composable
private fun Stamp(m: Mark, modifier: Modifier, tilt: Float) = Box(modifier.pops(from = 2.2f, ms = 200).graphicsLayer { rotationZ = tilt }.clip(RoundedCornerShape(14.dp)).background(Color(m.color)).padding(20.dp, 6.dp)) { Words(m.label, size = 34) }

/** One at a time, thrown to the right or to the left. A tap shows more photos of the same one: the next, or on the left the one before. The two marks of the game say what that means: the first one is right. */
@Composable
fun Swipe(d: Deal, game: Game) = Table {
    val marks = game.marks
    var said by remember { mutableStateOf(emptyList<Int>()) }
    var off by remember { mutableStateOf<Int?>(null) }
    var shot by remember { mutableIntStateOf(0) }
    /** How far the photo on top is to the side, in dp. */
    val lean = remember { Animatable(0f) }
    val scope = rememberCoroutineScope()
    val n = said.size
    fun say(v: Int) {
        if (off != null) return
        off = v
        d.sounds.play(if (v == 1) "swoosh" else "pick", .9f + n * .06f); d.sounds.buzz(if (v == 1) 10 else 22)
        d.fx.burst(listOf(Color(marks[v].color), Color.White), if (v == 1) .6f else 1.3f, Offset(d.fx.width * if (v == 1) .2f else .8f, d.fx.height * .45f))
        scope.launch {
            lean.animateTo(if (v == 1) -900f else 900f, tween(240))
            val all = said + v
            if (all.size == d.pics.size) return@launch d.end(all.mapIndexed { k, x -> d.pics[k] to x }, d.pics)
            lean.snapTo(0f); said = all; off = null; shot = 0
        }
    }
    val saying by rememberUpdatedState(::say)
    val shots = d.pics[n].shots
    val flip by rememberUpdatedState { by: Int -> if (off == null && shots.size > 1) { d.sounds.play("tap", 1 + by * .1f); d.sounds.buzz(8); shot = (shot + by + shots.size) % shots.size } }
    Column(Modifier.fillMaxSize().padding(horizontal = 10.dp), Arrangement.spacedBy(10.dp)) {
        Box(Modifier.weight(1f).fillMaxWidth().semantics { contentDescription = "Photo ${shot + 1} of ${shots.size}" }.pointerInput(Unit) { detectTapGestures { flip(if (it.x < size.width / 3) -1 else 1) } }.pointerInput(Unit) {
            detectHorizontalDragGestures(
                onDragEnd = { if (lean.value > 70) saying(0) else if (lean.value < -70) saying(1) else scope.launch { lean.animateTo(0f, tween(200, easing = Out)) } },
                onDragCancel = { scope.launch { lean.animateTo(0f) } },
            ) { change, by -> change.consume(); if (off == null) scope.launch { lean.snapTo(lean.value + by / density) } }
        }) {
            for (k in (n + 1 downTo n)) if (k < d.pics.size) key(k) {
                val top = k == n
                val big by animateFloatAsState(if (top || off != null) 1f else .94f, tween(200), label = "next")
                Box(Modifier.fillMaxSize().graphicsLayer { if (top) { translationX = lean.value * density; rotationZ = lean.value / 22 } else { scaleX = big; scaleY = big } }.clip(RoundedCornerShape(22.dp))) {
                    val p = d.pics[k]
                    if (!top) Photo(p, Modifier.fillMaxSize(), 32)
                    // All of them are there already, so a tap never shows an empty screen.
                    else p.shots.forEachIndexed { x, s -> Photo(Pic.of(p.name, listOf(s)), Modifier.fillMaxSize().graphicsLayer { alpha = if (x == shot) 1f else 0f }, 32) }
                    if (top && p.shots.size > 1) Row(Modifier.align(Alignment.TopCenter).padding(12.dp, 8.dp), Arrangement.spacedBy(5.dp)) { for (x in p.shots.indices) Box(Modifier.weight(1f).height(4.dp).clip(RoundedCornerShape(4.dp)).background(if (x == shot) Color.White else Color(0x59FFFFFF))) }
                    if (top) (off ?: if (lean.value > 40) 0 else if (lean.value < -40) 1 else null)?.let { v -> key(v) { Stamp(marks[v], Modifier.align(if (v == 0) Alignment.TopStart else Alignment.TopEnd).padding(22.dp, 74.dp), if (v == 0) -10f else 10f) } }
                }
            }
            Pill("${n + 1} of ${d.pics.size}", Modifier.align(Alignment.TopCenter).padding(top = 22.dp), size = 14)
        }
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            for (v in listOf(1, 0)) Tap({ say(v) }, Modifier.weight(1f).height(64.dp).clip(RoundedCornerShape(14.dp)).background(Color(marks[v].color))) { Words(marks[v].label, size = 21) }
        }
    }
}

/** Four at a time, one tap. With [seconds], whoever takes too long gets a random one. */
@Composable
private fun Four(d: Deal, ask: (Int) -> String, value: (Int) -> Int, seconds: Int? = null) = Table {
    var got by remember { mutableStateOf(emptyList<Int>()) }
    var won by remember { mutableStateOf<Int?>(null) }
    var late by remember { mutableStateOf(false) }
    val round = got.size
    val time = remember { Animatable(1f) }
    fun pick(k: Int, slow: Boolean = false) {
        if (won != null) return
        d.sounds.play(if (slow) "slow" else "pick", 1 + round * .1f)
        if (slow) d.sounds.buzz(40, 40, 40) else { d.sounds.buzz(22); d.fx.burst(listOf(Color.White, C.gold, C.pink), 1.4f) }
        late = slow; won = k
    }
    LaunchedEffect(round, won) {
        val w = won
        if (w != null) {
            delay(700)
            val all = got + (round * 4 + w)
            if ((round + 2) * 4 > d.pics.size) return@LaunchedEffect d.end(all.mapIndexed { r, k -> d.pics[k] to value(r) }, d.pics)
            got = all; won = null; late = false
        } else if (seconds != null) {
            time.snapTo(1f)
            launch { for (s in 1..2) { delay(if (s == 1) (seconds - 2) * 1000L else 1000L); d.sounds.play("tick", 1 + s * .2f) } }
            // Counted by the clock, so it also works for people who turned animations off.
            launch { time.animateTo(0f, tween(seconds * 1000, easing = LinearEasing)) }
            delay(seconds * 1000L)
            pick((0..3).random(), slow = true)
        }
    }
    Column(Modifier.fillMaxSize().padding(horizontal = 10.dp), Arrangement.spacedBy(8.dp)) {
        key(round, late) { Ask(if (late) "Too slow! Luck saved one" else ask(round), modifier = Modifier.pops(from = .8f)) }
        if (seconds != null) Box(Modifier.fillMaxWidth().height(6.dp).clip(RoundedCornerShape(6.dp)).background(C.glass)) { Box(Modifier.fillMaxSize().graphicsLayer { scaleX = time.value; transformOrigin = TransformOrigin(0f, 0f) }.background(C.gold)) }
        for (y in 0..1) Row(Modifier.weight(1f).zIndex(if (won != null && won!! / 2 != y) 1f else 0f), Arrangement.spacedBy(6.dp)) {
            for (k in y * 2..y * 2 + 1) key(round, k) {
                val p = d.pics[round * 4 + k]
                val fall by animateFloatAsState(if (won != null && won != k) 1f else 0f, tween(600, easing = Fall), label = "fall")
                Tap({ pick(k) }, Modifier.weight(1f).fillMaxHeight().zIndex(if (won != null && won != k) 1f else 0f).graphicsLayer { translationY = fall * 900 * density; rotationZ = fall * if (k % 2 == 0) -28f else 24f }.pops(k * 50, .7f).clip(RoundedCornerShape(14.dp)).then(if (won == k) Modifier.border(4.dp, C.gold, RoundedCornerShape(14.dp)) else Modifier), p.name.ifEmpty { "Photo ${k + 1}" }, enabled = won == null) {
                    Photo(p, Modifier.fillMaxSize(), 19)
                }
            }
        }
    }
}

@Composable
fun Save(d: Deal) = Four(d, { if (it == 0) "Save one!" else "And now?" }, { 0 }, 3)

@Composable
fun Likely(d: Deal) {
    val start = remember { askFrom(d.pics) }
    Four(d, { "Who would ${ASKS[(start + it) % ASKS.size].first}?" }, { (start + it) % ASKS.size })
}

/** Faces fly by until it's tapped. Then it slows down, and whoever it stops at is the one. */
@Composable
fun Wheel(d: Deal) = Table {
    var won by remember { mutableStateOf(emptyList<Int>()) }
    var at by remember { mutableIntStateOf(0) }
    /** 0 spinning, 1 slowing down, 2 there. */
    var state by remember { mutableIntStateOf(0) }
    val left = d.pics.indices.filter { it !in won }
    val on = left[at % left.size]
    val role = won.size
    LaunchedEffect(state) {
        when (state) {
            0 -> while (true) { delay(75); at++ }
            1 -> { for (step in listOf(90L, 120, 170, 240, 330)) { delay(step); d.sounds.play("tick"); at++ }; delay(260); state = 2 }
            else -> {
                d.sounds.play("hot"); d.sounds.buzz(20, 30, 60); d.fx.burst(GOLD, 2.2f, d.fx.middle)
                delay(1000)
                val all = won + on
                if (all.size == WHEEL.size) d.end(all.mapIndexed { r, k -> d.pics[k] to r }, d.pics) else { won = all; state = 0 }
            }
        }
    }
    Column(Modifier.fillMaxSize().padding(horizontal = 10.dp), Arrangement.spacedBy(10.dp)) {
        key(role) { Ask("Your ${WHEEL[role].lowercase()} is…", modifier = Modifier.pops(from = .8f)) }
        val shape = RoundedCornerShape(22.dp)
        Tap({ d.sounds.play("tap"); d.sounds.buzz(15); state = 1 }, Modifier.weight(1f).fillMaxWidth().clip(shape).border(4.dp, if (state == 2) C.gold else C.glass, shape), "Stop", enabled = state == 0) {
            // All of them are there all the time, so nothing has to load while they fly by.
            d.pics.forEachIndexed { k, p -> Photo(p, Modifier.fillMaxSize().graphicsLayer { alpha = if (k == on) 1f else 0f }, 32) }
            if (state == 2) Stamp(Game.Wheel.marks[role], Modifier.align(Alignment.TopStart).padding(22.dp), -10f)
        }
        Row(Modifier.height(92.dp), Arrangement.spacedBy(8.dp)) {
            WHEEL.forEachIndexed { r, name ->
                Box(Modifier.weight(1f).fillMaxHeight().clip(RoundedCornerShape(12.dp)).background(C.glass), Alignment.Center) {
                    val k = won.getOrNull(r)
                    if (k == null) Words(name, size = 14, color = C.faint)
                    else { Photo(d.pics[k], Modifier.fillMaxSize().pops(), 0); Pill(name, Modifier.align(Alignment.BottomStart).padding(6.dp), Color(Game.Wheel.marks[r].color), 12) }
                }
            }
        }
        Box(Modifier.fillMaxWidth().height(52.dp), Alignment.Center) { Words(listOf("Tap to stop", "Wait for it…", "There you go")[state], size = 18, color = C.gold) }
    }
}
