package com.tierdrop.app.ui

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.BiasAlignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import android.graphics.BitmapFactory
import android.util.Base64
import coil3.compose.AsyncImage
import com.tierdrop.app.BuildConfig
import com.tierdrop.app.Pic
import com.tierdrop.app.R
import com.tierdrop.app.Shot

object C {
    val bg = Color(0xFF0C0C10)
    val sheet = Color(0xFF1D1E26)
    val glass = Color(0x1CFFFFFF)
    val faint = Color(0xA6FFFFFF)
    val ink = Color(0xFF20253A)
    val pink = Color(0xFFFF3D7F)
    val gold = Color(0xFFFFC53D)
    val orange = Color(0xFFFF9A3D)
    val green = Color(0xFF4BE08A)
    val money = Color(0xFF1F9D55)
    val blue = Color(0xFF4A9BFF)
    val bad = Color(0xFFFF8B90)
    val shade = Color(0xA8000000)
    val tiers = listOf(Color(0xFFFF5A5F), orange, gold, Color(0xFF2BCB92), blue)
    val fates = listOf(pink, gold, Color(0xFF5B6078))
}

/** Quick off the mark, soft landing. Nearly everything moves like this. */
val Out = CubicBezierEasing(.22f, 1f, .36f, 1f)
/** Overshoots a little, for things that land with a thud. */
val Thud = CubicBezierEasing(.2f, 1.5f, .4f, 1f)

private val Nunito = FontFamily(Font(R.font.nunito_bold, FontWeight.Bold), Font(R.font.nunito_extrabold, FontWeight.ExtraBold))

@Composable
fun Words(text: String, modifier: Modifier = Modifier, size: Int = 16, color: Color = Color.White, align: TextAlign? = null, bold: Boolean = true, lines: Int = Int.MAX_VALUE) =
    Text(text, modifier, color, fontSize = size.sp, lineHeight = (size * if (size > 24) 1.08f else 1.3f).sp, fontFamily = Nunito, fontWeight = if (bold) FontWeight.ExtraBold else FontWeight.Bold, letterSpacing = 0.sp, textAlign = align, maxLines = lines, overflow = TextOverflow.Ellipsis)

/** Anything that can be tapped. It gives a little under the finger. */
@Composable
fun Tap(onClick: () -> Unit, modifier: Modifier = Modifier, label: String? = null, enabled: Boolean = true, give: Float = .97f, content: @Composable BoxScope.() -> Unit) {
    val touch = remember { MutableInteractionSource() }
    val pressed by touch.collectIsPressedAsState()
    val scale by animateFloatAsState(if (pressed) give else 1f, tween(120), label = "give")
    Box(
        modifier.graphicsLayer { scaleX = scale; scaleY = scale }.clickable(touch, null, enabled, role = Role.Button, onClick = onClick).then(if (label != null) Modifier.semantics { contentDescription = label } else Modifier),
        Alignment.Center, content = content,
    )
}

@Composable
fun Btn(text: String, modifier: Modifier = Modifier, quiet: Boolean = false, enabled: Boolean = true, onClick: () -> Unit) =
    Tap(onClick, modifier.heightIn(min = 52.dp).clip(RoundedCornerShape(14.dp)).background(if (quiet || !enabled) C.glass else C.pink), enabled = enabled) {
        Words(text, Modifier.padding(14.dp, 8.dp), 18, if (enabled) Color.White else C.faint, TextAlign.Center)
    }

@Composable
fun Cross(label: String, modifier: Modifier = Modifier, onClick: () -> Unit) = Tap(onClick, modifier.size(48.dp), label) {
    Canvas(Modifier.size(15.dp)) {
        drawLine(Color.White, Offset.Zero, Offset(size.width, size.height), 3.dp.toPx(), StrokeCap.Round)
        drawLine(Color.White, Offset(size.width, 0f), Offset(0f, size.height), 3.dp.toPx(), StrokeCap.Round)
    }
}

@Composable
fun Field(value: String, onChange: (String) -> Unit, hint: String, modifier: Modifier = Modifier, keys: KeyboardOptions = KeyboardOptions.Default, actions: KeyboardActions = KeyboardActions.Default) =
    BasicTextField(
        value, onChange, modifier.semantics { contentDescription = hint }, singleLine = true, keyboardOptions = keys, keyboardActions = actions,
        textStyle = TextStyle(Color.White, 17.sp, FontWeight.Bold, fontFamily = Nunito), cursorBrush = SolidColor(C.pink),
        decorationBox = { inner ->
            Box(Modifier.fillMaxWidth().heightIn(min = 52.dp).clip(RoundedCornerShape(14.dp)).background(C.glass).padding(PaddingValues(16.dp, 10.dp)), Alignment.CenterStart) {
                if (value.isEmpty()) Words(hint, color = C.faint, size = 17, bold = false, lines = 1)
                inner()
            }
        },
    )

@Composable
fun Pill(text: String, modifier: Modifier = Modifier, color: Color = C.shade, size: Int = 13) =
    Box(modifier.clip(CircleShape).background(color).padding((size * .7f).dp, (size * .18f).dp)) { Words(text, size = size, color = if (color == C.gold || color == Color.White) C.ink else Color.White, lines = 1) }

/** Pops in when it first shows up. */
@Composable
fun Modifier.pops(wait: Int = 0, from: Float = 0f, ms: Int = 340): Modifier {
    val s = remember { Animatable(from) }
    LaunchedEffect(Unit) { s.animateTo(1f, tween(ms, wait, Thud)) }
    return graphicsLayer { scaleX = s.value; scaleY = s.value; alpha = if (from > 1f) 1f else ((s.value - from) / (1 - from) * 2).coerceIn(0f, 1f) }
}

// --- photos -------------------------------------------------------------------------------------

/** Where a photo is, on the website or on this phone. */
fun url(src: String) = if (src.startsWith("/")) BuildConfig.BASE_URL + src else src

private val previews = HashMap<String, ImageBitmap?>()
private fun preview(s: Shot) = s.tiny?.let { t -> previews.getOrPut(s.src) { runCatching { Base64.decode(t.substringAfter("base64,"), Base64.DEFAULT).let { BitmapFactory.decodeByteArray(it, 0, it.size).asImageBitmap() } }.getOrNull() } }

private fun keep(at: String?): BiasAlignment {
    val (x, y) = Regex("""([\d.]+)%""").findAll(at.orEmpty()).map { it.groupValues[1].toFloat() / 50 - 1 }.toList().let { (it.getOrNull(0) ?: 0f) to (it.getOrNull(1) ?: 0f) }
    return BiasAlignment(x, y)
}

@Composable
private fun Image(s: Shot, name: String, modifier: Modifier, filter: ColorFilter?) {
    val scale = if (s.wide) ContentScale.Fit else ContentScale.Crop
    val at = remember(s.at, s.wide) { if (s.wide) Alignment.Center else keep(s.at) }
    Box(modifier.background(Color.Black)) {
        remember(s.src) { preview(s) }?.let { androidx.compose.foundation.Image(it, null, Modifier.fillMaxSize(), at, scale, colorFilter = filter) }
        AsyncImage(url(s.src), name.ifEmpty { null }, Modifier.fillMaxSize(), alignment = at, contentScale = scale, colorFilter = filter)
    }
}

@Composable
private fun BoxScope.Name(text: String, size: Int, low: Dp = 0.dp, left: Boolean = false) {
    if (text.isNotEmpty() && size > 0) Box(Modifier.align(Alignment.BottomCenter).fillMaxWidth().background(Brush.verticalGradient(listOf(Color.Transparent, Color(0xC4000000)))).padding(if (left) 14.dp else 6.dp, (size * 1.9f).dp, if (left) 130.dp else 6.dp, 6.dp + low).clearAndSetSemantics {}, if (left) Alignment.CenterStart else Alignment.Center) {
        Words(text, size = size, align = if (left) TextAlign.Start else TextAlign.Center, lines = 2)
    }
}

/** One photo that fills its space, with a name on it. [size] 0 leaves the name out. */
@Composable
fun Photo(pic: Pic, modifier: Modifier = Modifier, size: Int = 13, filter: ColorFilter? = null) = Box(modifier.clipToBounds()) {
    Image(pic.shots[0], pic.name, Modifier.fillMaxSize(), filter)
    Name(pic.name, size)
}

private val shown = HashMap<String, Int>()
/** One big photo, or several to swipe through. Whichever was on show stays on show the next time around. */
@Composable
fun Photos(pic: Pic, modifier: Modifier = Modifier, size: Int = 26, low: Dp = 0.dp, filter: ColorFilter? = null, dots: Alignment = Alignment.BottomCenter, dotsIn: PaddingValues = PaddingValues(12.dp), left: Boolean = false) = Box(modifier.clipToBounds()) {
    val shots = pic.shots
    if (shots.size == 1) Image(shots[0], pic.name, Modifier.fillMaxSize(), filter)
    else {
        val pager = rememberPagerState(shown[pic.src] ?: 0) { shots.size }
        LaunchedEffect(pager.currentPage) { shown[pic.src] = pager.currentPage }
        HorizontalPager(pager, Modifier.fillMaxSize(), beyondViewportPageCount = 1) { Image(shots[it], if (it == 0) pic.name else "", Modifier.fillMaxSize(), filter) }
        Name(pic.name, size, low + if (dots == Alignment.BottomCenter) 14.dp else 0.dp, left)
        Canvas(Modifier.align(dots).padding(dotsIn).padding(bottom = if (dots == Alignment.BottomCenter) low else 0.dp).size((shots.size * 13 + 8).dp, 6.dp)) {
            var x = 0f
            for (k in shots.indices) {
                val w = if (k == pager.currentPage) 16.dp.toPx() else 6.dp.toPx()
                drawRoundRect(if (k == pager.currentPage) Color.White else Color(0x80FFFFFF), Offset(x, 0f), androidx.compose.ui.geometry.Size(w, this.size.height), androidx.compose.ui.geometry.CornerRadius(this.size.height))
                x += w + 7.dp.toPx()
            }
        }
        return@Box
    }
    Name(pic.name, size, low, left)
}
