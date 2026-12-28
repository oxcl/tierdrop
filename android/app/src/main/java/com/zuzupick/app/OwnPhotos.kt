package com.zuzupick.app

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Matrix
import android.net.Uri
import android.provider.OpenableColumns
import androidx.exifinterface.media.ExifInterface
import java.io.File
import java.util.UUID
import kotlin.math.max
import kotlin.math.min
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json

/** The set someone made on this phone. It stays here until they ask for a link, and it's still there tomorrow. */
class OwnPhotos(private val context: Context) {
    private val dir = File(context.filesDir, "own").apply { mkdirs() }
    private val file = File(dir, "set.json")

    fun load(): PhotoSet? = runCatching { Json.decodeFromString<PhotoSet>(file.readText()) }.getOrNull()

    /** Keeps [set], and throws away photos that aren't in it any more. */
    suspend fun keep(set: PhotoSet?) = withContext(Dispatchers.IO) {
        if (set == null) file.delete() else file.writeText(Json.encodeToString(set))
        val used = set?.pics.orEmpty().flatMap { it.shots }.map { File(it.src.removePrefix("file://")).name }.toSet()
        dir.listFiles()?.filter { it.name != file.name && it.name !in used }?.forEach { it.delete() }
    }

    /** A copy of the photo that's small enough to play with, the right way up. Where it was taken isn't in it any more. */
    suspend fun add(uri: Uri): Pic = withContext(Dispatchers.IO) {
        val open = { context.contentResolver.openInputStream(uri) ?: throw ApiException("That photo didn't load.") }
        val size = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        open().use { BitmapFactory.decodeStream(it, null, size) }
        val long = max(size.outWidth, size.outHeight)
        if (long <= 0) throw ApiException("That file isn't a photo we can read.")
        // A GIF stays as it is, unless it's too big to send. Then it's a photo of how it starts.
        val head = ByteArray(32).also { b -> open().use { it.read(b) } }
        if (long <= MOVING && moves(head)) {
            val to = File(dir, "${UUID.randomUUID()}.${if (head[0] == 'G'.code.toByte()) "gif" else "webp"}")
            val fits = open().use { from -> to.outputStream().use { out ->
                val part = ByteArray(64 * 1024)
                var all = 0
                while (all <= MOST_BYTES) { val n = from.read(part); if (n < 0) break; out.write(part, 0, n); all += n }
                all <= MOST_BYTES
            } }
            if (fits) return@withContext pic(uri, to, size.outWidth, size.outHeight)
            to.delete()
        }
        val load = BitmapFactory.Options().apply { inSampleSize = max(1, Integer.highestOneBit(long / LONGEST)) }
        val raw = open().use { BitmapFactory.decodeStream(it, null, load) } ?: throw ApiException("That photo didn't load.")
        val turn = open().use { ExifInterface(it).rotationDegrees }
        val scale = min(1f, LONGEST.toFloat() / max(raw.width, raw.height))
        val turned = Bitmap.createBitmap(raw, 0, 0, raw.width, raw.height, Matrix().apply { postScale(scale, scale); postRotate(turn.toFloat()) }, true)
        // JPEG has no see-through parts, so they turn into the colour of the app.
        val flat = if (!turned.hasAlpha()) turned else Bitmap.createBitmap(turned.width, turned.height, Bitmap.Config.ARGB_8888).also { Canvas(it).run { drawColor(Color.rgb(12, 12, 16)); drawBitmap(turned, 0f, 0f, null) } }
        val to = File(dir, "${UUID.randomUUID()}.jpg")
        to.outputStream().use { flat.compress(Bitmap.CompressFormat.JPEG, 84, it) }
        pic(uri, to, flat.width, flat.height)
    }

    private fun pic(uri: Uri, file: File, w: Int, h: Int): Pic {
        val wide = w > h * 1.1f
        return Pic(nameFrom(called(uri)), "file://${file.path}", if (wide) null else "50% 25%", wide = wide, safe = true)
    }

    private fun called(uri: Uri): String =
        runCatching { context.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { if (it.moveToFirst()) it.getString(0) else null } }.getOrNull() ?: uri.lastPathSegment.orEmpty()

    private companion object {
        const val LONGEST = 1200
        /** What the website takes for pictures that move: this long, and this many bytes. */
        const val MOVING = 1400
        const val MOST_BYTES = 8_000_000
    }
}

/** Whether this is a GIF or a WebP that moves, going by its first bytes. */
fun moves(b: ByteArray): Boolean {
    fun text(at: Int) = String(b, at, 4, Charsets.ISO_8859_1)
    return b.size > 20 && (text(0) == "GIF8" || (text(0) == "RIFF" && text(8) == "WEBP" && text(12) == "VP8X" && b[20].toInt() and 2 != 0))
}
