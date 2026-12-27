package com.tierdrop.app.ui

import android.animation.ValueAnimator
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalDensity
import kotlin.math.cos
import kotlin.math.exp
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.roundToInt
import kotlin.math.sin
import kotlin.math.sqrt
import kotlin.random.Random

private enum class Kind { Spark, Paper, Ring }
private class Bit(var x: Float, var y: Float, var vx: Float, var vy: Float, val life: Float, var age: Float, val size: Float, val color: Color, val kind: Kind, val spin: Float = 0f)

val GOLD = listOf(C.gold, Color.White, C.orange)
private val PARTY = listOf(C.pink, C.gold, C.green, C.blue, Color.White, Color(0xFFB36BFF))

/** Sparks and confetti over everything, like lib/fx.ts on the website. Sizes are in dp until they're drawn. */
class Fx {
    private var bits = emptyList<Bit>()
    internal var flying by mutableStateOf(false)
    internal var frame by mutableLongStateOf(0)
    internal var width = 0f
    internal var height = 0f
    /** Where the finger last touched, in dp, so sparks can fly from there. */
    internal var finger = Offset.Zero
    /** Goes up with every hit, for whatever shakes along. */
    var hits by mutableIntStateOf(0)
        private set
    var force = 0f
        private set

    private fun add(more: List<Bit>) {
        if (!ValueAnimator.areAnimatorsEnabled()) return
        // Mad tapping mustn't pile up more than a phone can draw.
        bits = (bits + more).takeLast(420)
        flying = true
    }

    /** Sparks from the finger, or from [from] in dp. [power] 1 is a normal tap. */
    fun burst(colors: List<Color> = GOLD, power: Float = 1f, from: Offset? = null) {
        val (x, y) = from ?: finger
        add(listOf(Bit(x, y, 0f, 0f, .45f, 0f, 70 + 60 * power, colors[0], Kind.Ring)) + List((18 * power).roundToInt()) {
            val a = Random.nextFloat() * 6.29f
            val v = (250 + Random.nextFloat() * 650) * sqrt(power)
            Bit(x, y, cos(a) * v, sin(a) * v - 120, .45f + Random.nextFloat() * .4f, 0f, 2.5f + Random.nextFloat() * 3, colors.random(), Kind.Spark)
        })
    }
    val middle get() = Offset(width / 2, height / 2)

    /** Two confetti cannons from the bottom corners, twice. */
    fun party() = add(listOf(0f, .35f).flatMap { wait -> listOf(false, true).flatMap { right -> List(55) {
        val a = (if (right) -2.15f else -1f) + (Random.nextFloat() - .5f) * .9f
        val v = (.6f + Random.nextFloat() * 1.9f) * max(700f, height * 1.15f)
        Bit(if (right) width else 0f, height * .92f, cos(a) * v * .75f, sin(a) * v, 2.4f + Random.nextFloat() * 1.2f, -wait - Random.nextFloat() * .1f, 7 + Random.nextFloat() * 6, PARTY.random(), Kind.Paper, Random.nextFloat() * 6 - 3)
    } } })

    /** A short jolt, as if it got hit. */
    fun jolt(by: Float = 7f) { force = by; hits++ }

    internal fun step(dt: Float) {
        for (b in bits) {
            b.age += dt
            if (b.age < 0 || b.kind == Kind.Ring) continue
            // Paper floats, sparks shoot off and drop.
            val drag = exp(-(if (b.kind == Kind.Paper) 1.9f else 3.2f) * dt)
            b.vx *= drag
            b.vy = b.vy * drag + (if (b.kind == Kind.Paper) 400 else 900) * dt
            b.x += b.vx * dt
            b.y += b.vy * dt
        }
        bits = bits.filter { it.age < it.life && it.y < height + 30 }
        if (bits.isEmpty()) flying = false
    }

    @Composable
    fun Layer() {
        val z = LocalDensity.current.density
        LaunchedEffect(flying) {
            var last = 0L
            while (flying) withFrameNanos { now ->
                if (last != 0L) step(min(.04f, (now - last) / 1e9f))
                last = now
                frame = now
            }
        }
        Canvas(Modifier.fillMaxSize().onSizeChanged { width = it.width / z; height = it.height / z }) {
            frame
            for (b in bits) {
                if (b.age < 0) continue
                val t = min(1f, b.age / b.life)
                val fade = if (t < .6f) 1f else (1 - t) / .4f
                val at = Offset(b.x * z, b.y * z)
                when (b.kind) {
                    Kind.Ring -> drawCircle(b.color, b.size * z * (1 - (1 - t).pow(3)), at, (1 - t) * .8f, Stroke(9 * z * (1 - t)))
                    Kind.Spark -> drawLine(b.color, at, Offset(at.x - b.vx * .035f * z, at.y - b.vy * .035f * z), b.size * z * (1 - t * .6f), StrokeCap.Round, alpha = fade)
                    Kind.Paper -> withTransform({
                        translate(at.x + sin(b.age * 5 + b.spin) * 7 * z, at.y)
                        rotate(Math.toDegrees((b.spin + b.age * b.spin).toDouble()).toFloat(), Offset.Zero)
                        scale(1f, cos(b.age * 9 + b.spin), Offset.Zero)
                    }) { drawRect(b.color, Offset(-b.size / 2 * z, -b.size * .8f * z), Size(b.size * z, b.size * 1.6f * z), fade) }
                }
            }
        }
    }
}

val LocalFx = staticCompositionLocalOf<Fx> { error("No effects") }
