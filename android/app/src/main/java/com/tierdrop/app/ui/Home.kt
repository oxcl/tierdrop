package com.tierdrop.app.ui

import android.animation.ValueAnimator
import androidx.compose.animation.Crossfade
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.GridItemSpan
import androidx.compose.foundation.lazy.grid.LazyGridItemSpanScope
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.PageSize
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.GenericShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.layout
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import com.tierdrop.app.AppModel
import com.tierdrop.app.MINE
import com.tierdrop.app.Pic
import com.tierdrop.app.Screen
import com.tierdrop.app.SetCard
import com.tierdrop.app.card
import kotlinx.coroutines.delay

private val whole: LazyGridItemSpanScope.() -> GridItemSpan = { GridItemSpan(maxLineSpan) }

/** Runs a row out to the edges of a screen that has 16 dp at the sides. */
fun Modifier.edge() = layout { m, c ->
    val side = 16.dp.roundToPx()
    val p = m.measure(c.copy(minWidth = 0, maxWidth = c.maxWidth + side * 2))
    layout(c.maxWidth, p.height) { p.place(-side, 0) }
}

@Composable
fun Home(m: AppModel) {
    var beat by remember { mutableIntStateOf(0) }
    val life = LocalLifecycleOwner.current
    LaunchedEffect(life) { if (ValueAnimator.areAnimatorsEnabled()) life.repeatOnLifecycle(Lifecycle.State.RESUMED) { while (true) { delay(2200); beat++ } } }
    // Sorting keeps the order they came in for sets that are doing equally well.
    val hot = remember(m.feed) { m.feed.sortedByDescending { it.heat } }
    fun go(s: SetCard) { m.sounds.play("tap"); m.show(s.id) }
    LazyVerticalGrid(GridCells.Adaptive(150.dp), Modifier.fillMaxSize().statusBarsPadding(), contentPadding = PaddingValues(16.dp, 0.dp, 16.dp, 40.dp), horizontalArrangement = Arrangement.spacedBy(12.dp), verticalArrangement = Arrangement.spacedBy(18.dp)) {
        item(span = whole) {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Row(Modifier.fillMaxWidth().height(52.dp), Arrangement.SpaceBetween, Alignment.CenterVertically) {
                    Words("tierdrop", size = 21)
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Tap({ m.open(Screen.Create) }, Modifier.height(38.dp).clip(CircleShape).background(C.glass)) { Words("+ Create", Modifier.padding(horizontal = 14.dp)) }
                        Tap({ m.open(Screen.You) }, Modifier.height(48.dp).padding(start = 16.dp)) { Words("You") }
                    }
                }
                Words("Trending", size = 32)
            }
        }
        m.note?.let { n -> item(span = whole) { Column(verticalArrangement = Arrangement.spacedBy(10.dp)) { Words(n, color = C.gold); if (hot.isEmpty()) Btn("Try again", quiet = true) { m.load() } } } }
        if (hot.isNotEmpty()) item(span = whole) {
            val top = hot.take(5)
            BoxWithConstraints(Modifier.edge()) {
                val wide = minOf(maxWidth * .87f, 520.dp)
                HorizontalPager(rememberPagerState { top.size }, pageSize = PageSize.Fixed(wide), contentPadding = PaddingValues(horizontal = 16.dp), pageSpacing = 12.dp, beyondViewportPageCount = 1) { k -> Hero(top[k], k + 1, beat) { go(top[k]) } }
            }
        }
        m.mine?.let { s -> item(span = whole) { Shelf("Yours", listOf(card(s))) { c, _ -> SetTile(c, 0) { m.show(MINE) } } } }
        val winning = hot.filter { it.top != null }.take(12)
        if (winning.isNotEmpty()) item(span = whole) { Shelf("Winning right now", winning) { s, _ -> Winning(s) { go(s) } } }
        if (hot.isNotEmpty()) {
            item(span = whole) { Shelf("Popular", m.feed.sortedByDescending { it.plays }.take(10)) { s, k -> SetTile(s, 1, k + 1) { go(s) } } }
            item(span = whole) {
                Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(22.dp)).background(Color(0xFF2A1420)).padding(20.dp), Arrangement.spacedBy(14.dp), Alignment.CenterVertically) {
                    Column(Modifier.weight(1f), Arrangement.spacedBy(4.dp)) { Words("Your friends, your crushes, your lunch", size = 20); Words("Add your own photos, send the link, settle it.", size = 14, color = C.faint) }
                    Btn("Create") { m.open(Screen.Create) }
                }
            }
            item(span = whole) { Shelf("New", m.feed.sortedByDescending { it.created }.take(10)) { s, _ -> SetTile(s, 2) { go(s) } } }
            item(span = whole) { Words("Everything", size = 22) }
            items(hot) { s -> SetTile(s, 0, wide = Modifier.fillMaxWidth()) { go(s) } }
        }
    }
}

@Composable
fun Shelf(title: String, sets: List<SetCard>, tile: @Composable (SetCard, Int) -> Unit) = Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
    Words(title, size = 22)
    LazyRow(Modifier.edge(), contentPadding = PaddingValues(horizontal = 16.dp), horizontalArrangement = Arrangement.spacedBy(12.dp)) { itemsIndexed(sets) { k, s -> tile(s, k) } }
}

private fun face(s: SetCard, k: Int) = (s.faces.ifEmpty { listOf(Pic.of("", listOf(s.cover))) }).let { it[k % it.size] }.copy(more = emptyList(), wide = false)

/** A set on a shelf: two of its faces against each other. [turn] says which two, so it doesn't look the same on every shelf. */
@Composable
fun SetTile(s: SetCard, turn: Int, rank: Int? = null, wide: Modifier = Modifier.width(168.dp), onClick: () -> Unit) = Tap(onClick, wide, s.title) {
    Column(Modifier.fillMaxWidth()) {
        Box(Modifier.fillMaxWidth().height(190.dp).clip(RoundedCornerShape(18.dp))) {
            Row(horizontalArrangement = Arrangement.spacedBy(2.dp)) { for (k in 0..1) Photo(face(s, turn * 2 + k), Modifier.weight(1f).fillMaxHeight(), 0) }
            if (rank != null) {
                Box(Modifier.align(Alignment.BottomCenter).fillMaxWidth().height(90.dp).background(Brush.verticalGradient(listOf(Color.Transparent, Color(0x99000000)))))
                Words("$rank", Modifier.align(Alignment.BottomStart).padding(start = 9.dp).offset(y = 6.dp), 72)
            }
        }
        Words(s.title, Modifier.padding(top = 8.dp), 16, lines = 2)
        Words(s.about, size = 13, color = C.faint, lines = 1)
    }
}

@Composable
private fun Winning(s: SetCard, onClick: () -> Unit) = Tap(onClick, Modifier.width(112.dp), "${s.top!!.name} is winning ${s.title}") {
    Column(horizontalAlignment = Alignment.CenterHorizontally) {
        Box(Modifier.size(104.dp, 112.dp)) {
            Photo(s.top.pic.copy(wide = false), Modifier.size(104.dp).clip(CircleShape).border(3.dp, C.gold, CircleShape), 0)
            Pill("${s.top.share}%", Modifier.align(Alignment.BottomCenter), C.gold, 14)
        }
        Words(s.top.name.ifEmpty { "This one" }, Modifier.padding(top = 6.dp), 15, align = TextAlign.Center, lines = 2)
        Words(s.title, size = 13, color = C.faint, align = TextAlign.Center, lines = 2)
    }
}

/** Two halves of a whole, with a slanted cut between them. */
private val LeftHalf = GenericShape { z, _ -> moveTo(0f, 0f); lineTo(z.width, 0f); lineTo(z.width * .79f, z.height); lineTo(0f, z.height); close() }
private val RightHalf = GenericShape { z, _ -> moveTo(z.width * .21f, 0f); lineTo(z.width, 0f); lineTo(z.width, z.height); lineTo(0f, z.height); close() }

/** The hottest sets, big. Who's facing whom changes all the time. */
@Composable
private fun Hero(s: SetCard, rank: Int, beat: Int, onClick: () -> Unit) = Tap(onClick, Modifier.fillMaxWidth().height(400.dp).clip(RoundedCornerShape(24.dp)).background(Color.Black), s.title, give = .985f) {
    val pairs = maxOf(1, s.faces.size / 2)
    Crossfade((beat + rank - 1) % pairs, Modifier.fillMaxSize(), tween(500), label = "pair") { k ->
        Box(Modifier.fillMaxSize()) {
            Photo(face(s, k * 2), Modifier.fillMaxWidth(.56f).fillMaxHeight().clip(LeftHalf), 0)
            Photo(face(s, k * 2 + 1), Modifier.align(Alignment.TopEnd).fillMaxWidth(.56f).fillMaxHeight().clip(RightHalf), 0)
        }
    }
    Box(Modifier.align(Alignment.TopCenter).offset(y = 130.dp).rotate(-8f).size(58.dp).clip(CircleShape).background(C.pink), Alignment.Center) { Words("VS", size = 21) }
    Row(Modifier.align(Alignment.BottomCenter).fillMaxWidth().background(Brush.verticalGradient(0f to Color.Transparent, .75f to Color(0xEE000000))).padding(18.dp, 70.dp, 18.dp, 18.dp), Arrangement.spacedBy(12.dp), Alignment.Bottom) {
        Column(Modifier.weight(1f)) { Words("#$rank trending", size = 14, color = C.gold); Words(s.title, size = 28); Words(s.about, size = 14, color = C.faint) }
        Box(Modifier.clip(CircleShape).background(Color.White).padding(22.dp, 11.dp)) { Words("Play", size = 17, color = C.bg) }
    }
}
