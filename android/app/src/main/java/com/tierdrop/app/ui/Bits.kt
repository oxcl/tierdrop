package com.tierdrop.app.ui

import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.graphics.vector.PathParser
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil3.compose.AsyncImage
import com.tierdrop.app.BuildConfig
import com.tierdrop.app.Item
import com.tierdrop.app.Mood
import com.tierdrop.app.R

object C {
    var dark by mutableStateOf(false)
    val ink = Color(0xFF20253A)
    val text get() = if (dark) Color(0xFFF2F4FF) else ink
    val muted get() = if (dark) Color(0xFFA5ACCA) else Color(0xFF5D6480)
    val line get() = if (dark) Color(0xFF333860) else Color(0xFFE2E6F0)
    val soft get() = if (dark) Color(0xFF1D2040) else Color(0xFFF3F5FB)
    val bg get() = if (dark) Color(0xFF12142A) else Color.White
    val card get() = if (dark) Color(0xFF1D2040) else Color.White
    val link get() = if (dark) Color(0xFF8FC0FF) else blueD
    val bad get() = if (dark) Color(0xFFFF8B90) else Color(0xFFC9343C)
    val good get() = if (dark) Color(0xFF5FDCAE) else Color(0xFF14805A)
    val board get() = if (dark) Color(0xFF1D2040) else Color(0xFF1A1D35)
    val row = Color(0xFF2A2E4D)
    val night = Color(0xFF15183A)
    val blue = Color(0xFF1F7AF5)
    val blueD = Color(0xFF1558B8)
    val sky = Color(0xFF4A9BFF)
    val sun = Color(0xFFFFC53D)
    val sunD = Color(0xFFDB9E12)
    val tiers = listOf(Color(0xFFFF5A5F), Color(0xFFFF9A3D), sun, Color(0xFF2BCB92), sky)
    private val tiles = listOf(0xFFFF8F92, 0xFFFFB469, 0xFFFFD665, 0xFF6FE0B5, 0xFF85BBFF, 0xFFB79BFF, 0xFFFF9FCE, 0xFF72DBE6).map { Color(it) }
    private val posters = listOf(0xFFE8434A to 0xFFB52B32, 0xFF2F7DF6 to 0xFF1C5BC2, 0xFF0E9F93 to 0xFF08766D, 0xFF7244DB to 0xFF5229AD, 0xFFD8408C to 0xFFA92668, 0xFFE0651A to 0xFFAD480B, 0xFF2F9150 to 0xFF1F6B39, 0xFF4146D6 to 0xFF2C30A6).map { (a, b) -> Color(a) to Color(b) }
    private fun hash(s: String) = (s.codePoints().toArray().fold(7) { h, c -> h * 31 + c }.toUInt() % 8u).toInt()
    fun tile(name: String) = tiles[hash(name)]
    /** A list's own colour and its darker edge. The website picks the same ones. */
    fun poster(id: String) = posters[hash(id)]
}

val Fredoka = FontFamily(Font(R.font.fredoka_semibold, FontWeight.SemiBold))
val Nunito = FontFamily(Font(R.font.nunito_bold, FontWeight.Bold), Font(R.font.nunito_extrabold, FontWeight.ExtraBold))

@Composable
fun Title(text: String, modifier: Modifier = Modifier, size: Int = 28, color: Color = C.text, align: TextAlign? = null) =
    Text(text, modifier, color, fontSize = size.sp, lineHeight = (size * 1.14f).sp, fontFamily = Fredoka, fontWeight = FontWeight.SemiBold, letterSpacing = 0.sp, textAlign = align)

@Composable
fun Body(text: String, modifier: Modifier = Modifier, size: Int = 17, color: Color = C.text, bold: Boolean = false, align: TextAlign? = null, maxLines: Int = Int.MAX_VALUE) =
    Text(text, modifier, color, fontSize = size.sp, lineHeight = (size * 1.35f).sp, fontFamily = Nunito, fontWeight = if (bold) FontWeight.ExtraBold else FontWeight.Bold, letterSpacing = 0.sp, textAlign = align, maxLines = maxLines)

/** The chunky surface everything tappable is made of: it sits on an edge and sinks when pressed. */
@Composable
fun Chunky(
    onClick: () -> Unit, modifier: Modifier = Modifier, color: Color = C.card, edge: Color = C.line, outline: Boolean = true,
    radius: Dp = 22.dp, enabled: Boolean = true, label: String? = null, content: @Composable BoxScope.() -> Unit,
) {
    val touch = remember { MutableInteractionSource() }
    val pressed by touch.collectIsPressedAsState()
    val sink by animateDpAsState(if (pressed) 5.dp else 0.dp, label = "sink")
    val shape = RoundedCornerShape(radius)
    Box(
        modifier
            .clickable(touch, null, enabled, role = Role.Button, onClick = onClick)
            .then(if (label != null) Modifier.semantics { contentDescription = label } else Modifier)
            .drawBehind {
                val top = 5.dp.toPx()
                drawRoundRect(edge, Offset(0f, top), Size(size.width, size.height - top), CornerRadius(radius.toPx()))
            }
            .padding(bottom = 5.dp),
        propagateMinConstraints = true,
    ) {
        Box(
            Modifier.offset { IntOffset(0, sink.roundToPx()) }.clip(shape).background(color).then(if (outline) Modifier.border(2.5.dp, edge, shape) else Modifier),
            contentAlignment = Alignment.Center, content = content,
        )
    }
}

enum class Look(val color: Color, val edge: Color, val text: Color) {
    Main(C.blue, C.blueD, Color.White),
    Quiet(Color.White, Color(0xFFE2E6F0), C.ink),
    Glass(Color.White.copy(alpha = .2f), Color.Black.copy(alpha = .16f), Color.White),
    Sun(C.sun, C.sunD, C.ink),
    Off(Color(0xFFE2E6F0), Color(0xFFCBD1E0), Color(0xFF5D6480)),
}

@Composable
fun Btn(text: String, modifier: Modifier = Modifier, look: Look = Look.Main, enabled: Boolean = true, small: Boolean = false, onClick: () -> Unit) {
    val l = if (enabled) look else Look.Off
    val night = C.dark && (l == Look.Quiet || l == Look.Off)
    Chunky(onClick, modifier.heightIn(min = if (small) 49.dp else 59.dp), if (night) C.card else l.color, if (night) C.line else l.edge, outline = l == Look.Quiet, radius = if (small) 13.dp else 16.dp, enabled = enabled) {
        Title(text, Modifier.padding(horizontal = if (small) 16.dp else 20.dp, vertical = 8.dp), if (small) 16 else 20, if (night) (if (enabled) C.text else C.muted) else l.text, TextAlign.Center)
    }
}

@Composable
fun Link(text: String, modifier: Modifier = Modifier, color: Color = C.muted, onClick: () -> Unit) =
    Box(modifier.clip(RoundedCornerShape(12.dp)).clickable(role = Role.Button, onClick = onClick).heightIn(min = 48.dp).padding(horizontal = 14.dp), Alignment.Center) {
        Body(text, size = 15, color = color, align = TextAlign.Center)
    }

@Composable
fun Cross(label: String, color: Color = C.muted, onClick: () -> Unit) =
    Box(Modifier.size(48.dp).clip(RoundedCornerShape(24.dp)).clickable(role = Role.Button, onClick = onClick).semantics { contentDescription = label }, Alignment.Center) {
        Canvas(Modifier.size(15.dp)) {
            drawLine(color, Offset.Zero, Offset(size.width, size.height), 3.dp.toPx(), StrokeCap.Round)
            drawLine(color, Offset(size.width, 0f), Offset(0f, size.height), 3.dp.toPx(), StrokeCap.Round)
        }
    }

@Composable
fun Field(value: String, onChange: (String) -> Unit, hint: String, modifier: Modifier = Modifier, keys: KeyboardOptions = KeyboardOptions.Default, actions: KeyboardActions = KeyboardActions.Default, single: Boolean = true) =
    BasicTextField(
        value, onChange, modifier.semantics { contentDescription = hint }, singleLine = single, maxLines = 4, keyboardOptions = keys, keyboardActions = actions,
        textStyle = TextStyle(C.text, 17.sp, FontWeight.Bold, fontFamily = Nunito), cursorBrush = SolidColor(C.blue),
        decorationBox = { inner ->
            Box(Modifier.fillMaxWidth().heightIn(min = 52.dp).clip(RoundedCornerShape(14.dp)).background(C.soft).border(2.dp, C.line, RoundedCornerShape(14.dp)).padding(PaddingValues(16.dp, 10.dp)), Alignment.CenterStart) {
                if (value.isEmpty()) Body(hint, color = C.muted)
                inner()
            }
        },
    )

/** Stickers that come with the app, so the introduction shows at once, even offline. Copies of the website's. */
private val packed = mapOf(
    "🍕" to R.drawable.e_1f355, "🍣" to R.drawable.e_1f363, "🍔" to R.drawable.e_1f354, "🌮" to R.drawable.e_1f32e, "💘" to R.drawable.e_1f498,
    "✅" to R.drawable.e_2705, "📅" to R.drawable.e_1f4c5, "🎉" to R.drawable.e_1f389, "🎨" to R.drawable.e_1f3a8,
)

/** Where an item's art lives, if it has any. */
internal fun picture(item: Item): String? {
    val (image, emoji) = item.image to item.emoji
    return BuildConfig.BASE_URL + when {
        image != null -> if (image.startsWith("logo-")) "/logo/${image.drop(5)}.webp" else "/i/$image"
        // Text and keyboards disagree about the invisible "show as picture" mark, so it's left out.
        emoji != null -> "/e/" + emoji.codePoints().toArray().filter { it != 0xfe0f }.joinToString("-") { it.toString(16) } + ".webp"
        else -> return null
    }
}

/** An item as a die-cut sticker: emoji art, an upload or logo (stickers already), or its first letter. Decorative: the name is always next to it. */
@Composable
fun Sticker(item: Item, modifier: Modifier = Modifier, tint: ColorFilter? = null) {
    BoxWithConstraints(modifier.aspectRatio(1f).clearAndSetSemantics {}, Alignment.Center) {
        val w = maxWidth
        val art: Any? = packed[item.emoji].takeIf { item.image == null } ?: picture(item)
        var broken by remember(art) { mutableStateOf(false) }
        if (art != null && !broken) {
            AsyncImage(art, null, Modifier.fillMaxSize(), colorFilter = tint, onError = { broken = true })
            return@BoxWithConstraints
        }
        val shape = RoundedCornerShape(w * .17f)
        val frame = Modifier.size(w * .86f).drawBehind { drawRoundRect(C.ink.copy(alpha = .24f), Offset(0f, size.height * .03f), size, CornerRadius(size.width * .2f)) }.clip(shape).background(Color.White).padding(w * .04f).clip(RoundedCornerShape(w * .13f))
        Box(frame.background(C.tile(item.name)), Alignment.Center) {
            val size = with(LocalDensity.current) { (w * .46f).toSp() }
            Text(
                item.emoji ?: (if (item.name.isEmpty()) "?" else String(Character.toChars(item.name.codePointAt(0))).uppercase()), color = C.ink, fontSize = size, lineHeight = size * 1.1f,
                letterSpacing = 0.sp, fontFamily = Fredoka, fontWeight = FontWeight.SemiBold, maxLines = 1, softWrap = false,
            )
        }
    }
}

/** A sticker used as an icon. */
@Composable
fun Icon3D(emoji: String, modifier: Modifier = Modifier) = Sticker(Item("?", emoji), modifier)

/** An item's name on a white tag, readable on any colour. */
@Composable
fun Tag(text: String, modifier: Modifier = Modifier, size: Int = 20) = Box(
    modifier.drawBehind { drawRoundRect(C.ink.copy(alpha = .2f), Offset(0f, 4.dp.toPx()), this.size, CornerRadius(13.dp.toPx())) }.clip(RoundedCornerShape(13.dp)).background(Color.White).padding(13.dp, 5.dp),
) { Title(text, size = size, color = C.ink, align = TextAlign.Center) }

/** Three overlapping stickers, used on covers. */
@Composable
fun Fan(items: List<Item>, modifier: Modifier = Modifier) = BoxWithConstraints(modifier.fillMaxWidth().aspectRatio(1.45f)) {
    val w = maxWidth
    items.getOrNull(1)?.let { Sticker(it, Modifier.offset(w * .01f, w * .165f).size(w * .46f).rotate(-13f)) }
    items.getOrNull(2)?.let { Sticker(it, Modifier.offset(w * .53f, w * .165f).size(w * .46f).rotate(12f)) }
    Sticker(items[0], Modifier.offset(w * .19f, w * .02f).size(w * .62f).rotate(-2f))
}

/** Slowly turning light rays behind something important. [at] is the centre, as a fraction of the space. */
@Composable
fun Rays(color: Color, modifier: Modifier = Modifier, at: Offset = Offset(.5f, .4f)) {
    val turn by rememberInfiniteTransition(label = "rays").animateFloat(0f, 360f, infiniteRepeatable(tween(90_000, easing = LinearEasing)), label = "turn")
    Canvas(modifier.fillMaxSize().clipToBounds()) {
        val mid = Offset(size.width * at.x, size.height * at.y)
        val far = size.maxDimension * 1.2f
        val glow = Brush.radialGradient(0f to color, .3f to color, 1f to color.copy(alpha = 0f), center = mid, radius = far)
        for (k in 0 until 15) drawArc(glow, turn + k * 24f, 12f, true, mid - Offset(far, far), Size(far * 2, far * 2))
    }
}

@Composable
fun Bobbing(size: Int, mood: Mood, crown: Boolean = false) {
    val y by rememberInfiniteTransition(label = "bob").animateFloat(0f, -8f, infiniteRepeatable(tween(900), RepeatMode.Reverse), label = "y")
    Drip(size.dp, mood, crown, Modifier.offset(y = y.dp))
}

private fun path(d: String): Path = PathParser().parsePathString(d).toPath()
private val DROP = path("M60 10C74 36 104 55 104 84a44 40 0 0 1-88 0C16 55 46 36 60 10Z")
private val DROP_EDGE = path("M60 14C74 40 104 60 104 90a44 40 0 0 1-88 0C16 60 46 40 60 14Z")
private val SHINE = path("M31 74c2-13 9-21 16-29")
private val CROWN = path("M40 26 36 4l13 9L60 0l11 13 13-9-4 22Z")
private val SMILE = path("M49 99a11 10 0 0 0 22 0Z")
private val SMIRK = path("M52 101q10 7 18-3")
private val FROWN = path("M50 107q10-10 20 0")
private val LIDS = path("M34 82h20M66 82h20")
private val PUPILS = path("M38 83a6 7 0 0 0 13 0M70 83a6 7 0 0 0 13 0")

/** Drip, the mascot: a tear drop with opinions. */
@Composable
fun Drip(size: Dp, mood: Mood = Mood.Happy, crown: Boolean = false, modifier: Modifier = Modifier, look: Float = 0f) = Canvas(modifier.size(size, size * 1.17f)) {
    scale(this.size.width / 120f, Offset.Zero) {
        val thick = Stroke(5f, cap = StrokeCap.Round)
        for (p in listOf(DROP, DROP_EDGE)) drawPath(p, Color.White, style = Stroke(11f, join = StrokeJoin.Round))
        drawPath(DROP_EDGE, Color(0xFF1B66CC))
        drawPath(DROP, C.sky)
        drawPath(SHINE, Color.White.copy(alpha = .55f), style = Stroke(6f, cap = StrokeCap.Round))
        if (mood == Mood.Smug) {
            drawPath(LIDS, C.ink, style = thick)
            drawPath(PUPILS, C.ink)
        } else for (x in listOf(45f, 75f)) {
            val tall = if (mood == Mood.Wow) 13f else 11f
            drawOval(Color.White, Offset(x - 10, 82 - tall), Size(20f, tall * 2))
            drawCircle(C.ink, 5.5f, Offset((if (x < 60) 46f else 74f) + look * 5, 83f))
            drawCircle(Color.White, 1.8f, Offset((if (x < 60) 48f else 76f) + look * 5, 81f))
        }
        when (mood) {
            Mood.Happy -> drawPath(SMILE, C.ink)
            Mood.Wow -> drawOval(C.ink, Offset(54f, 98f), Size(12f, 16f))
            Mood.Smug -> drawPath(SMIRK, C.ink, style = thick)
            Mood.Cry -> drawPath(FROWN, C.ink, style = thick)
        }
        if (crown) {
            drawPath(CROWN, Color.White, style = Stroke(9f, join = StrokeJoin.Round))
            drawPath(CROWN, C.sun)
        }
    }
}
