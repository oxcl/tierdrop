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
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.tierdrop.app.FATES
import com.tierdrop.app.Game
import com.tierdrop.app.Means
import com.tierdrop.app.Pic
import com.tierdrop.app.PhotoSet
import com.tierdrop.app.Shared
import com.tierdrop.app.TIERS
import com.tierdrop.app.versus

private data class Tile(val pic: Pic, val label: String, val color: Color, val crowd: Int?)

@Composable
private fun Tiles(tiles: List<Tile>, modifier: Modifier, size: Int, wait: Int = 0) = Row(modifier, Arrangement.spacedBy(6.dp, Alignment.CenterHorizontally)) {
    tiles.forEachIndexed { k, t ->
        Box(Modifier.weight(1f, fill = tiles.size > 1).widthIn(max = 190.dp).fillMaxHeight().pops(wait + k * 80).clip(RoundedCornerShape(12.dp))) {
            Photo(t.pic, Modifier.fillMaxSize(), size)
            Pill(t.label, Modifier.align(Alignment.TopStart).padding(5.dp), t.color, 13)
            if (t.crowd != null) Pill("${t.crowd}%", Modifier.align(Alignment.TopEnd).padding(5.dp).pops(), Color.White, 12)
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

/** The end of any game. Also what others see when they open a shared one, and then [name] says whose it is. */
@Composable
fun Ending(game: Game, set: PhotoSet, outcome: List<List<Int>>, crowd: List<Int?>?, name: String? = null, vs: Shared? = null, foot: @Composable () -> Unit) {
    val whose = when (name) { null -> "My"; "Guest" -> "Someone's"; else -> "$name's" }
    val tiles = outcome.mapIndexed { at, (k, v) ->
        val label = when (game.means) { Means.Price -> "$$v"; Means.Fate -> FATES[v]; Means.Streak -> "$v in a row"; else -> if (game == Game.Knockout && at > 1) "3–4" else "$v" }
        Tile(set.pics[k], label, when (game.means) { Means.Fate -> C.fates[v]; Means.Price -> C.money; else -> C.shade }, crowd?.getOrNull(at))
    }
    val against = vs?.let { versus(game, set, outcome, it) }
    val some = crowd?.any { it != null } == true
    if (game.means == Means.Place || game.means == Means.Streak) {
        val title = when {
            game == Game.King -> if (name == null) "Still on the throne, ${outcome[0][1]} in a row" else "$whose king, ${outcome[0][1]} in a row"
            game == Game.Last -> "Last one standing"
            name == null -> if (game == Game.Rank) "Your number one" else "Your winner"
            else -> "$whose ${if (game == Game.Rank) "number one" else "winner"}"
        }
        val line = against ?: crowd?.firstOrNull()?.let { if (it < 10) "Hot take! Only $it% end up here" else "$it% end up with the same one" }
        return Winner(tiles[0].pic, title, {
            if (line != null) Pill(line, Modifier.padding(bottom = 12.dp).pops(), C.gold, 15)
            // Nine more need two rows.
            for (row in tiles.drop(1).let { if (it.size > 5) it.chunked((it.size + 1) / 2) else listOf(it) }) if (row.isNotEmpty()) Tiles(row, Modifier.fillMaxWidth().padding(bottom = 6.dp).height(if (tiles.size > 6) 92.dp else 116.dp), if (row.size > 4) 0 else 12, 450)
        }, foot)
    }
    Box(Modifier.fillMaxSize().statusBarsPadding().navigationBarsPadding().padding(12.dp, 52.dp, 12.dp, 10.dp), Alignment.TopCenter) {
        Column(Modifier.widthIn(max = 640.dp).fillMaxSize(), Arrangement.spacedBy(8.dp), Alignment.CenterHorizontally) {
            Words(when (game) { Game.Mini -> if (name == null) "Fight me" else "$whose tier list"; Game.Team -> "$whose $15 team"; else -> if (name == null) "No regrets?" else "$whose choices" }, Modifier.pops(100, 1.7f, 420), 38, align = TextAlign.Center)
            if (against != null) Pill(against, Modifier.pops(500), C.gold, 15)
            Column(Modifier.weight(1f).fillMaxWidth(), Arrangement.spacedBy(6.dp, Alignment.CenterVertically)) {
                when (game) {
                    Game.Mini -> for (t in TIERS.indices) Row(Modifier.weight(1f, fill = false).height(120.dp).fillMaxWidth().clip(RoundedCornerShape(14.dp)).background(C.sheet).padding(end = 5.dp), Arrangement.spacedBy(5.dp)) {
                        Box(Modifier.width(46.dp).fillMaxHeight().background(C.tiers[t]), Alignment.Center) { Words(TIERS[t], size = 26, color = C.ink) }
                        val row = tiles.filterIndexed { at, _ -> outcome[at][1] == t }
                        for (x in row) Box(Modifier.weight(1f, fill = false).widthIn(max = if (x.pic.wide) 130.dp else 74.dp).fillMaxHeight().padding(vertical = 5.dp).clip(RoundedCornerShape(10.dp))) {
                            Photo(x.pic, Modifier.fillMaxSize(), 0)
                            if (x.crowd != null) Pill("${x.crowd}%", Modifier.align(Alignment.BottomCenter).padding(4.dp).pops(), Color.White, 11)
                        }
                    }
                    Game.Team -> tiles.chunked(if (tiles.size > 9) 4 else if (tiles.size > 4) 3 else 2).let { rows -> for (r in rows) Tiles(r, Modifier.weight(1f, fill = false).height(260.dp).fillMaxWidth(), 14, 200) }
                    else -> for (r in tiles.chunked(3)) Tiles(r, Modifier.weight(1f, fill = false).height(150.dp).fillMaxWidth(), 12, 200)
                }
            }
            if (some) Words(when (game) { Game.Mini -> "The numbers: how many put them in the same tier"; Game.Team -> "The numbers: how many picked them too"; else -> "The numbers: how many did the same" }, size = 13, color = C.faint)
            else if (game == Game.Team) (15 - outcome.sumOf { it[1] }).let { if (it > 0) Words("$$it left over. Interesting.", size = 14, color = C.faint) }
            foot()
        }
    }
}
