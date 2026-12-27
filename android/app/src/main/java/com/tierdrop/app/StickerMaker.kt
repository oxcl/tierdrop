package com.tierdrop.app

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.Path
import android.graphics.Rect
import android.graphics.RectF
import android.net.Uri
import android.os.Build
import androidx.exifinterface.media.ExifInterface
import java.io.ByteArrayOutputStream
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sqrt

/**
 * Turns a picture into a finished sticker, the way the website does in lib/picture.ts. Location data in the photo is gone afterwards.
 *
 * A picture with a see-through background gets a die-cut border around its shape. Any other picture becomes a print with rounded corners.
 */
object StickerMaker {
    /** The server only takes this size. */
    const val SIZE = 480
    private const val BORDER = 20
    private const val DROP = 13
    private const val FIT = SIZE - 2 * BORDER - 2 * DROP
    private val smooth = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)

    fun make(context: Context, uri: Uri): ByteArray {
        val pic = open(context, uri)
        val out = (if (pic.hasAlpha()) cutout(pic) else null) ?: print(pic)
        val webp = if (Build.VERSION.SDK_INT >= 30) Bitmap.CompressFormat.WEBP_LOSSY else @Suppress("DEPRECATION") Bitmap.CompressFormat.WEBP
        return ByteArrayOutputStream().also { out.compress(webp, 88, it) }.toByteArray()
    }

    /** At most 1024 pixels on the longer side, the right way up. */
    private fun open(context: Context, uri: Uri): Bitmap {
        val open = { context.contentResolver.openInputStream(uri) ?: throw ApiException("That picture didn't load.") }
        val size = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        open().use { BitmapFactory.decodeStream(it, null, size) }
        val long = max(size.outWidth, size.outHeight)
        if (long <= 0) throw ApiException("That file isn't a picture we can read.")
        val load = BitmapFactory.Options().apply { inSampleSize = max(1, Integer.highestOneBit(long / 1024)) }
        val raw = open().use { BitmapFactory.decodeStream(it, null, load) } ?: throw ApiException("That picture didn't load.")
        val turn = open().use { ExifInterface(it).rotationDegrees }
        val scale = min(1f, 1024f / max(raw.width, raw.height))
        return Bitmap.createBitmap(raw, 0, 0, raw.width, raw.height, Matrix().apply { postScale(scale, scale); postRotate(turn.toFloat()) }, true)
    }

    /** The shape with a white border, or null when the picture has no see-through background. */
    private fun cutout(pic: Bitmap): Bitmap? {
        val (w, h) = pic.width to pic.height
        val px = IntArray(w * h).also { pic.getPixels(it, 0, w, 0, 0, w, h) }
        var clear = 0
        var ink = 0
        var pale = 0
        var (l, t) = w to h
        var (r, b) = -1 to -1
        for (y in 0 until h) for (x in 0 until w) {
            val c = px[y * w + x]
            if (Color.alpha(c) < 40) { clear++; continue }
            l = min(l, x); t = min(t, y); r = max(r, x); b = max(b, y)
            if (Color.alpha(c) > 128) { ink++; if (minOf(Color.red(c), Color.green(c), Color.blue(c)) > 215) pale++ }
        }
        if (clear < w * h * .02 || r < 0) return null
        val out = Bitmap.createBitmap(SIZE, SIZE, Bitmap.Config.ARGB_8888)
        val to = Canvas(out)
        var room = FIT.toFloat()
        // White logos go on a dark tile, or nobody would see them.
        if (pale > ink * .8) {
            val at = (SIZE - FIT) / 2f
            to.drawRoundRect(at, at - 5, at + FIT, at - 5 + FIT, 64f, 64f, Paint(Paint.ANTI_ALIAS_FLAG).apply { color = 0xff20253a.toInt() })
            room *= .7f
        }
        val (cw, ch) = (r - l + 1) to (b - t + 1)
        val s = room / max(cw, ch)
        val (x, y) = (SIZE - cw * s) / 2 to (SIZE - ch * s) / 2 - 5
        to.drawBitmap(pic, Rect(l, t, r + 1, b + 1), RectF(x, y, x + cw * s, y + ch * s), smooth)
        dieCut(out)
        return out
    }

    /** A print that keeps the picture's shape: scenes stay wide and portraits stay tall. Only extreme shapes are cropped. */
    private fun print(pic: Bitmap): Bitmap {
        val (w, h) = pic.width.toFloat() to pic.height.toFloat()
        val shape = (w / h).coerceIn(.72f, 1.78f)
        val room = (SIZE - 2 * BORDER).toFloat()
        val (pw, ph) = if (shape > 1) room to room / shape else room * shape to room
        val (x, y) = (SIZE - pw) / 2 to (SIZE - ph) / 2 - 4
        val out = Bitmap.createBitmap(SIZE, SIZE, Bitmap.Config.ARGB_8888)
        val to = Canvas(out)
        fun card(dy: Float, fill: Int) = to.drawRoundRect(x - 15, y - 15 + dy, x + pw + 15, y + ph + 15 + dy, 48f, 48f, Paint(Paint.ANTI_ALIAS_FLAG).apply { color = fill })
        card(11f, Color.argb(61, 20, 23, 44))
        card(0f, Color.WHITE)
        to.clipPath(Path().apply { addRoundRect(RectF(x, y, x + pw, y + ph), 34f, 34f, Path.Direction.CW) })
        val s = max(pw / w, ph / h)
        // Faces are near the top of tall pictures, so more is cut from the bottom.
        val (left, top) = x + (pw - w * s) / 2 to y + (ph - h * s) * .25f
        to.drawBitmap(pic, null, RectF(left, top, left + w * s, top + h * s), smooth)
        return out
    }

    /** Gives the art its white border and drop shadow. The same as lib/diecut.ts on the website, with holes filled. */
    private fun dieCut(b: Bitmap) {
        val art = IntArray(SIZE * SIZE).also { b.getPixels(it, 0, SIZE, 0, 0, SIZE, SIZE) }
        val plate = grow(art)
        fillHoles(plate)
        val out = IntArray(art.size)
        for (at in art.indices) {
            val shade = if (at >= DROP * SIZE) plate[at - DROP * SIZE] * .24f else 0f
            val white = plate[at]
            val ink = Color.alpha(art[at]) / 255f
            val base = white + shade * (1 - white)
            val alpha = ink + base * (1 - ink)
            if (alpha == 0f) continue
            fun mix(own: Int, dark: Int) = ((own * ink + (255 * white + dark * shade * (1 - white)) * (1 - ink)) / alpha).roundToInt()
            out[at] = Color.argb((alpha * 255).roundToInt(), mix(Color.red(art[at]), 20), mix(Color.green(art[at]), 23), mix(Color.blue(art[at]), 44))
        }
        b.setPixels(out, 0, SIZE, 0, 0, SIZE, SIZE)
    }

    /** Coverage (0..1) of the shape grown by the border, from the exact distance to the nearest solid pixel. */
    private fun grow(art: IntArray): FloatArray {
        val d = DoubleArray(art.size) { if (Color.alpha(art[it]) > 110) 0.0 else 1e9 }
        for (x in 0 until SIZE) spread(d, x, SIZE)
        for (y in 0 until SIZE) spread(d, y * SIZE, 1)
        return FloatArray(d.size) { (BORDER + .5 - sqrt(d[it])).coerceIn(0.0, 1.0).toFloat() }
    }

    /** Squared distances along one row or column (Felzenszwalb and Huttenlocher). */
    private fun spread(d: DoubleArray, from: Int, step: Int) {
        val f = DoubleArray(SIZE) { d[from + it * step] }
        val at = IntArray(SIZE)
        val edge = DoubleArray(SIZE + 1).also { it[0] = Double.NEGATIVE_INFINITY; it[1] = Double.POSITIVE_INFINITY }
        fun meet(p: Int, q: Int) = (f[q] + q * q - f[p] - p * p) / (2 * q - 2 * p)
        var k = 0
        for (q in 1 until SIZE) {
            var s = meet(at[k], q)
            while (s <= edge[k]) s = meet(at[--k], q)
            at[++k] = q
            edge[k] = s
            edge[k + 1] = Double.POSITIVE_INFINITY
        }
        var j = 0
        for (q in 0 until SIZE) {
            while (edge[j + 1] < q) j++
            d[from + q * step] = (q - at[j]).toDouble() * (q - at[j]) + f[at[j]]
        }
    }

    private fun fillHoles(plate: FloatArray) {
        val outside = BooleanArray(plate.size).also { it[0] = true }
        val todo = ArrayDeque(listOf(0))
        while (todo.isNotEmpty()) {
            val at = todo.removeLast()
            val x = at % SIZE
            fun go(to: Int, ok: Boolean) { if (ok && !outside[to] && plate[to] < 1) { outside[to] = true; todo.add(to) } }
            go(at - 1, x > 0); go(at + 1, x < SIZE - 1); go(at - SIZE, at >= SIZE); go(at + SIZE, at < plate.size - SIZE)
        }
        for (k in plate.indices) if (!outside[k]) plate[k] = 1f
    }
}
