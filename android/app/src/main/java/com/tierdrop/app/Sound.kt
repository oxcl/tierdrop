package com.tierdrop.app

import android.content.Context
import android.media.AudioAttributes
import android.media.SoundPool
import android.os.VibrationEffect
import android.os.Vibrator
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.core.content.edit

/** Short effects for every pick. The files are made by shared/make-sounds.py. */
class Sounds(context: Context) {
    private val prefs = context.getSharedPreferences("settings", Context.MODE_PRIVATE)
    private val pool = SoundPool.Builder().setMaxStreams(5)
        .setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_GAME).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build()).build()
    private val ids = mapOf(
        "tap" to R.raw.tap, "pick" to R.raw.pick, "drop" to R.raw.drop, "tick" to R.raw.tick, "swoosh" to R.raw.swoosh, "hot" to R.raw.hot,
        "slow" to R.raw.slow, "roll" to R.raw.roll, "third" to R.raw.third, "second" to R.raw.second, "win" to R.raw.win,
    ).mapValues { pool.load(context, it.value, 1) }

    var on by mutableStateOf(prefs.getBoolean("sound", true))
        private set

    fun toggle() { on = !on; prefs.edit { putBoolean("sound", on) }; play("tap") }
    fun play(name: String, rate: Float = 1f) { if (on) pool.play(ids.getValue(name), 1f, 1f, 1, 0, rate) }

    private val motor = context.getSystemService(Vibrator::class.java)
    /** One short buzz, or several: buzz, pause, buzz. */
    fun buzz(vararg ms: Long = longArrayOf(12)) {
        runCatching { motor?.vibrate(if (ms.size == 1) VibrationEffect.createOneShot(ms[0], VibrationEffect.DEFAULT_AMPLITUDE) else VibrationEffect.createWaveform(longArrayOf(0) + ms, -1)) }
    }
}
