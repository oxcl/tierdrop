package com.tierdrop.app.ui

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.tierdrop.app.FATES
import com.tierdrop.app.Game
import com.tierdrop.app.Means
import com.tierdrop.app.Pic
import com.tierdrop.app.PhotoSet
import com.tierdrop.app.Round
import com.tierdrop.app.Shared
import com.tierdrop.app.TIERS
import com.tierdrop.app.alike
import com.tierdrop.app.versus

private data class Tile(val pic: Pic, val label: String, val color: Color, val crowd: Int?)

@Composable
private fun Tiles(tiles: List<Tile>, modifier: Modifier, size: Int, wait: Int = 0) = Row(modifier, Arrangement.spacedBy(6.dp, Alignment.CenterHorizontally)) {
    tiles.forEachIndexed { k, t ->
        Box(Modifier.weight(1f, fill = tiles.size > 1).widthIn(max = 190.dp).fillMaxHeight().pops(wait + k * 80).clip(RoundedCornerShape(12.dp))) {
            Photo(t.pic, Modifier.fillMaxSize(), size)
            Pill(t.label, Modifier.align(Alignment.TopStart).padding(5.dp), t.color, 13)
            if (t.crowd != null) Pill("${t.crowd}%", Modifier.align(if (size == 0) Alignment.BottomEnd else Alignment.TopEnd).padding(5.dp).pops(), Color.White, 12)
        }
    }
}

/** A winner fills the screen. Everything else is below. */
@Composable
fun Winner(pic: Pic, title: String, extra: @Composable ColumnScope.() -> Unit = {}, foot: @Composable () -> Unit) = Box(Modifier.fillMaxSize().background(C.bg)) {
    val up = remember { Animatable(1f) }
    LaunchedEffect(Unit) { up.animateTo(0f, tween(600, easing = Out)) }
    BoxWithConstraints(Modifier.fillMaxSize()) {
        // A wide photo sits above the words instead of behind them.
        Photos(pic, Modifier.fillMaxWidth().height(if (pic.wide) maxHeight * .62f else maxHeight), 0, dots = Alignment.TopCenter, dotsIn = PaddingValues(top = 86.dp))
    }
    Column(
        Modifier.align(Alignment.BottomCenter).fillMaxWidth().graphicsLayer { translationY = up.value * 160 * density; alpha = 1 - up.value }
            .background(Brush.verticalGradient(0f to Color.Transparent, .4f to Color(0xD0000000), 1f to Color(0xF0000000))).navigationBarsPadding().padding(14.dp, 110.dp, 14.dp, 10.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Words(title, size = 17, color = C.gold, align = TextAlign.Center)
        if (pic.name.isNotEmpty()) Words(pic.name, Modifier.padding(top = 4.dp, bottom = 12.dp).pops(150, 1.7f, 420), if (pic.name.length > 14) 38 else 50, align = TextAlign.Center)
        extra()
        Box(Modifier.widthIn(max = 640.dp).padding(top = 12.dp)) { foot() }
    }
}

/** How one round went. */
@Composable
private fun Recap(set: PhotoSet, r: Round, game: Game) {
    val tiles = r.outcome.mapIndexed { at, (k, v) ->
        val label = when (game.means) { Means.Price -> "$$v"; Means.Fate -> FATES[v]; Means.Streak -> "$v in a row"; else -> if (game == Game.Knockout && at > 1) "3–4" else "$v" }
        Tile(set.pics[k], label, when (game.means) { Means.Fate -> C.fates[v]; Means.Price -> C.money; else -> C.shade }, r.crowd.getOrNull(at))
    }
    if (game.means == Means.Tier) for (t in TIERS.indices) Row(Modifier.height(80.dp).fillMaxWidth().clip(RoundedCornerShape(14.dp)).background(C.sheet).padding(end = 5.dp), Arrangement.spacedBy(5.dp)) {
        Box(Modifier.width(46.dp).fillMaxHeight().background(C.tiers[t]), Alignment.Center) { Words(TIERS[t], size = 26, color = C.ink) }
        for (x in tiles.filterIndexed { at, _ -> r.outcome[at][1] == t }) Box(Modifier.weight(1f, fill = false).widthIn(max = if (x.pic.wide) 105.dp else 58.dp).fillMaxHeight().padding(vertical = 5.dp).clip(RoundedCornerShape(10.dp))) {
            Photo(x.pic, Modifier.fillMaxSize(), 0)
            if (x.crowd != null) Pill("${x.crowd}%", Modifier.align(Alignment.BottomCenter).padding(4.dp), Color.White, 11)
        }
    } else for (row in tiles.chunked(if (game == Game.Fmk) 3 else if (tiles.size > 5) minOf(5, (tiles.size + 1) / 2) else 5)) Tiles(row, Modifier.fillMaxWidth().height(124.dp), if (row.size > 4) 0 else 12)
}

/** The end of a mix: who won, and how it came to that. Others see the same when they open a shared one, and then [name] says whose it is. */
@Composable
fun Finale(set: PhotoSet, rounds: List<Round>, top: Int, share: Int? = null, name: String? = null, vs: Shared? = null, foot: @Composable () -> Unit) = BoxWithConstraints(Modifier.fillMaxSize().background(C.bg)) {
    val high = maxHeight * .74f
    val pic = set.pics[top]
    var under by remember { mutableIntStateOf(0) }
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()), horizontalAlignment = Alignment.CenterHorizontally) {
        Box(Modifier.fillMaxWidth().height(high)) {
            // A wide photo sits above the words instead of behind them.
            Photos(pic, Modifier.fillMaxWidth().height(if (pic.wide) high * .72f else high), 0, dots = Alignment.TopCenter, dotsIn = PaddingValues(top = 86.dp))
            Words(set.title, Modifier.align(Alignment.TopCenter).statusBarsPadding().padding(50.dp, 13.dp), 16, align = TextAlign.Center, lines = 1)
            Column(Modifier.align(Alignment.BottomCenter).fillMaxWidth().background(Brush.verticalGradient(0f to Color.Transparent, .9f to C.bg, 1f to C.bg)).padding(14.dp, 110.dp, 14.dp, 6.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                Words("${when (name) { null -> "Your"; "Guest" -> "Someone's"; else -> "$name's" }} number one", size = 17, color = C.gold, align = TextAlign.Center)
                if (pic.name.isNotEmpty()) Words(pic.name, Modifier.padding(top = 4.dp, bottom = 10.dp).pops(150, 1.7f, 420), if (pic.name.length > 14) 38 else 50, align = TextAlign.Center)
                val line = vs?.let { versus(set, rounds, it) } ?: share?.let { if (it < 10) "Hot take! Only $it% end up here" else "$it% end up with the same one" }
                if (line != null) Pill(line, Modifier.padding(bottom = 8.dp).pops(), C.gold, 15)
            }
        }
        Column(Modifier.widthIn(max = 640.dp).padding(horizontal = 14.dp), Arrangement.spacedBy(8.dp)) {
            rounds.forEachIndexed { k, r ->
                val game = r.kind ?: return@forEachIndexed
                Row(Modifier.fillMaxWidth().padding(top = 12.dp), Arrangement.spacedBy(9.dp), Alignment.CenterVertically) {
                    if (rounds.size > 1) Words("Round ${k + 1}", size = 14, color = C.gold)
                    Words(game.title, Modifier.weight(1f), 21)
                    vs?.rounds?.getOrNull(k)?.takeIf { it.game == r.game }?.let { Words("${alike(game, r.outcome, it.outcome)}% the same", size = 14, color = C.gold) }
                }
                Recap(set, r, game)
            }
            if (rounds.any { r -> r.crowd.any { it != null } }) Words("The numbers: how many people did the same", size = 13, color = C.faint)
        }
        Spacer(Modifier.height(with(LocalDensity.current) { under.toDp() }))
    }
    Box(Modifier.align(Alignment.BottomCenter).onSizeChanged { under = it.height }.fillMaxWidth().background(Brush.verticalGradient(0f to Color.Transparent, .35f to C.bg, 1f to C.bg)).navigationBarsPadding().padding(14.dp, 34.dp, 14.dp, 10.dp), Alignment.Center) { Box(Modifier.widthIn(max = 640.dp)) { foot() } }
}
