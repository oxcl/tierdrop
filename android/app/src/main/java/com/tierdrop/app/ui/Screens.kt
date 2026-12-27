package com.tierdrop.app.ui

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.ClipData
import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts.PickMultipleVisualMedia
import androidx.activity.result.contract.ActivityResultContracts.PickVisualMedia
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.GridItemSpan
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.saveable.rememberSaveableStateHolder
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.layout.layout
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.core.content.FileProvider
import androidx.core.view.WindowCompat
import androidx.lifecycle.compose.LifecycleResumeEffect
import androidx.lifecycle.lifecycleScope
import coil3.compose.AsyncImage
import com.tierdrop.app.DraftItem
import com.tierdrop.app.AppModel
import com.tierdrop.app.BuildConfig
import com.tierdrop.app.Daily
import com.tierdrop.app.Draft
import com.tierdrop.app.Item
import com.tierdrop.app.ListCard
import com.tierdrop.app.Me
import com.tierdrop.app.Mood
import com.tierdrop.app.Result
import com.tierdrop.app.Screen
import com.tierdrop.app.engine.GAMES
import com.tierdrop.app.engine.MAX_ITEMS
import com.tierdrop.app.engine.MIN_ITEMS
import com.tierdrop.app.say
import java.io.File
import java.time.Duration
import java.time.Instant
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

@Composable
fun App(m: AppModel) {
    BackHandler(m.stack.size > 1) { m.back() }
    val kept = rememberSaveableStateHolder()
    AnimatedContent(m.stack.last(), transitionSpec = { fadeIn(tween(180)) togetherWith fadeOut(tween(120)) }, label = "screen", contentKey = { it.toString() }) { s ->
        // Remembers where each page was scrolled to, and that a winner was already revealed.
        kept.SaveableStateProvider(s.toString()) { when (s) {
            Screen.Home -> Home(m)
            Screen.Create -> Create(m)
            Screen.You -> You(m)
            is Screen.List -> ListScreen(m, s)
            is Screen.Play -> PlayScreen(m, s.game)
            is Screen.Party -> PartyScreen(m, s.code)
            is Screen.Result -> ResultScreen(m, s)
        } }
    }
}

// --- shared pieces ---------------------------------------------------------------------------

internal sealed interface Load<out T> {
    data object Busy : Load<Nothing>
    data class Bad(val why: String) : Load<Nothing>
    data class Ok<T>(val value: T) : Load<T>
}

/** Loads something, showing progress and a retry button until it's there. */
@Composable
internal fun <T> Loader(key: Any, fetch: suspend () -> T, back: AppModel? = null, content: @Composable (T) -> Unit) {
    var state by remember(key) { mutableStateOf<Load<T>>(Load.Busy) }
    var tries by remember(key) { mutableIntStateOf(0) }
    LaunchedEffect(key, tries) {
        state = Load.Busy
        state = try { Load.Ok(fetch()) } catch (e: Exception) { Load.Bad(e.say()) }
    }
    if (back != null && state !is Load.Ok) Box(Modifier.statusBarsPadding().padding(4.dp)) { Cross("Back") { back.back() } }
    when (val s = state) {
        Load.Busy -> Box(Modifier.fillMaxWidth().safeDrawingPadding().padding(60.dp), Alignment.Center) { Bobbing(110, Mood.Wow) }
        is Load.Bad -> Column(Modifier.fillMaxWidth().safeDrawingPadding().padding(30.dp, 60.dp), Arrangement.spacedBy(18.dp), Alignment.CenterHorizontally) {
            Drip(110.dp, Mood.Cry)
            Title(s.why, size = 22, align = TextAlign.Center)
            Btn("Try again") { tries++ }
        }
        is Load.Ok -> content(s.value)
    }
}

/** A scrolling page with a full-colour top and a rounded sheet below it. */
@Composable
internal fun PosterPage(m: AppModel, id: String, top: @Composable ColumnScope.() -> Unit, onBack: () -> Unit = { m.back() }, content: @Composable ColumnScope.() -> Unit) {
    val (color, edge) = C.poster(id)
    LightBars(true)
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState())) {
        Box(Modifier.fillMaxWidth().background(color)) {
            Rays(edge.copy(alpha = .55f), Modifier.matchParentSize())
            Box(Modifier.statusBarsPadding().padding(4.dp)) { Cross("Back", Color.White, onBack) }
            Column(Modifier.fillMaxWidth().statusBarsPadding().padding(20.dp, 30.dp, 20.dp, 64.dp), horizontalAlignment = Alignment.CenterHorizontally, content = top)
        }
        Column(Modifier.align(Alignment.CenterHorizontally).widthIn(max = 720.dp).fillMaxWidth().pull(40.dp).clip(RoundedCornerShape(36.dp, 36.dp)).background(C.bg).padding(horizontal = 18.dp).padding(top = 18.dp).navigationBarsPadding().imePadding(), content = content)
    }
}

/** Slides something up over what's above it, without leaving a hole below. */
private fun Modifier.pull(by: androidx.compose.ui.unit.Dp) = layout { box, limits ->
    val p = box.measure(limits)
    layout(p.width, p.height - by.roundToPx()) { p.place(0, -by.roundToPx()) }
}

/** White status bar icons while a coloured page is showing. */
@Composable
internal fun LightBars(white: Boolean) {
    val view = LocalView.current
    val night = C.dark
    DisposableEffect(white, night) {
        val bars = WindowCompat.getInsetsController((view.context as Activity).window, view)
        bars.isAppearanceLightStatusBars = !white && !night
        onDispose { bars.isAppearanceLightStatusBars = !night }
    }
}

/** A scrolling page with a back button. */
@Composable
internal fun Page(m: AppModel, content: @Composable ColumnScope.() -> Unit) = Box(Modifier.fillMaxSize(), Alignment.TopCenter) {
    Column(Modifier.widthIn(max = 600.dp).fillMaxSize().verticalScroll(rememberScrollState()).safeDrawingPadding().imePadding().padding(horizontal = 20.dp)) {
        Box(Modifier.offset(x = (-14).dp)) { Cross("Back") { m.back() } }
        content()
        Box(Modifier.height(30.dp))
    }
}

@Composable
internal fun ItemRow(item: Item, title: String, note: String? = null, number: Int? = null, onClick: (() -> Unit)? = null, end: @Composable () -> Unit = {}) =
    Row(Modifier.fillMaxWidth().then(if (onClick != null) Modifier.clickable(onClick = onClick) else Modifier).padding(vertical = 4.dp), Arrangement.spacedBy(14.dp), Alignment.CenterVertically) {
        if (number != null) Title("$number", Modifier.width(30.dp).clip(RoundedCornerShape(9.dp)).background(if (number == 1) C.sun else Color.Transparent), 21, if (number == 1) C.ink else C.text, TextAlign.Center)
        Sticker(item, Modifier.size(if (number != null && number <= 3) 80.dp else 62.dp))
        Column(Modifier.weight(1f)) { Body(title, bold = true); if (note != null) Body(note, size = 14, color = C.muted) }
        end()
    }

@Composable
internal fun Ask(text: String, yes: String, onNo: () -> Unit, onYes: () -> Unit) = AlertDialog(
    onNo, containerColor = C.card,
    confirmButton = { Link(yes, color = C.bad, onClick = onYes) }, dismissButton = { Link("Cancel", onClick = onNo) },
    text = { Body(text) },
)

@Composable
internal fun Safety(m: AppModel, listId: String, authorId: String, author: String) {
    var open by remember { mutableStateOf(false) }
    var note by remember { mutableStateOf("") }
    val scope = rememberCoroutineScope()
    fun run(done: String, then: () -> Unit = {}, work: suspend () -> Unit) = scope.launch { note = try { work(); then(); done } catch (e: Exception) { e.say() } }
    if (!open) return Box(Modifier.fillMaxWidth(), Alignment.Center) { Link("Report or block") { open = true; note = "" } }
    Column(Modifier.fillMaxWidth().padding(top = 16.dp).clip(RoundedCornerShape(18.dp)).background(C.soft).padding(16.dp), Arrangement.spacedBy(10.dp)) {
        if (note.isNotEmpty()) Body(note) else {
            Body("What's wrong with this list?", bold = true)
            for (r in listOf("Hateful or harassing", "Sexual or violent", "Uses someone's photo without consent", "Spam or something else"))
                Btn(r, Modifier.fillMaxWidth(), Look.Quiet, small = true) { run("Thanks. We'll take a look.") { m.api.report("list", listId, r) } }
            Btn("Report $author", Modifier.fillMaxWidth(), Look.Quiet, small = true) { run("Thanks. We'll take a look.") { m.api.report("user", authorId, "user reported") } }
            Btn("Block $author", Modifier.fillMaxWidth(), Look.Quiet, small = true) { run("You won't see lists from $author any more.") { m.api.block(authorId) } }
        }
        Link("Close", Modifier.align(Alignment.CenterHorizontally)) { open = false }
    }
}

internal fun open(context: Context, intent: Intent): Boolean = try { context.startActivity(intent); true } catch (e: ActivityNotFoundException) { false }

internal fun shareText(context: Context, text: String, picture: File? = null) {
    val send = Intent(Intent.ACTION_SEND).putExtra(Intent.EXTRA_TEXT, text)
    if (picture == null) send.type = "text/plain" else {
        val uri = FileProvider.getUriForFile(context, "${context.packageName}.files", picture)
        send.setType("image/png").putExtra(Intent.EXTRA_STREAM, uri).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION).clipData = ClipData.newRawUri("", uri)
    }
    open(context, Intent.createChooser(send, null))
}

// --- home ------------------------------------------------------------------------------------

@Composable
private fun Home(m: AppModel) {
    val h = m.home
    var error by remember { mutableStateOf<String?>(null) }
    var tries by remember { mutableIntStateOf(0) }
    var busy by remember { mutableStateOf(false) }
    // Runs again whenever the app or this page comes back, so yesterday's list never lingers.
    LifecycleResumeEffect(tries) {
        val job = lifecycleScope.launch { try { h.daily = m.api.daily() } catch (e: Exception) { e.say() } }
        onPauseOrDispose { job.cancel() }
    }
    LaunchedEffect(h.search, h.sort, tries) {
        val want = "${h.sort}/${h.search}/$tries"
        if (h.showing == want) return@LaunchedEffect
        if (h.search.isNotEmpty()) delay(300)
        error = null
        try {
            val p = m.api.lists(h.sort, h.search, 0)
            h.lists = p.lists
            h.more = p.more
            h.page = 0
            h.showing = want
        } catch (e: Exception) { error = e.say() }
    }
    val scope = rememberCoroutineScope()
    Column(Modifier.fillMaxSize().safeDrawingPadding()) {
        Row(Modifier.fillMaxWidth().padding(20.dp, 8.dp), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
            Drip(32.dp)
            Title("tierdrop", Modifier.weight(1f), 24)
            Link("You", color = C.text) { m.open(Screen.You) }
            Btn("Make a list", small = true) { m.open(Screen.Create) }
        }
        LazyVerticalGrid(GridCells.Adaptive(156.dp), Modifier.fillMaxSize(), contentPadding = PaddingValues(20.dp, 4.dp, 20.dp, 24.dp), verticalArrangement = Arrangement.spacedBy(16.dp), horizontalArrangement = Arrangement.spacedBy(14.dp)) {
            val wide: androidx.compose.foundation.lazy.grid.LazyGridItemSpanScope.() -> GridItemSpan = { GridItemSpan(maxLineSpan) }
            item(span = wide) {
                Column(Modifier.padding(top = 6.dp)) {
                    val d = h.daily
                    if (d != null && h.search.isEmpty()) DailyCard(m, d) { error = it }
                    else if (h.search.isEmpty()) Row(Modifier.padding(vertical = 14.dp), Arrangement.spacedBy(16.dp), Alignment.CenterVertically) {
                        Bobbing(92, Mood.Happy, crown = true)
                        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            Title("Tier lists you play", size = 32)
                            Body("Quick games in, your ranking out. Then find out who disagrees.", size = 16, color = C.muted)
                        }
                    }
                    val first = d?.list ?: h.lists?.firstOrNull()
                    if (h.search.isEmpty() && first != null) PartyBar(m, first.id)
                    Row(Modifier.padding(top = 22.dp, bottom = 6.dp), Arrangement.spacedBy(18.dp), Alignment.CenterVertically) {
                        for ((id, name) in listOf("hot" to "Hot", "new" to "New")) Box(
                            Modifier.clickable(role = Role.Tab) { h.sort = id }.semantics { selected = h.sort == id }.drawBehind { if (h.sort == id) drawRect(C.sun, Offset(0f, size.height - 5.dp.toPx()), Size(size.width, 5.dp.toPx())) }.padding(vertical = 7.dp),
                        ) { Title(name, color = if (h.sort == id) C.text else C.muted) }
                        Field(h.search, { h.search = it }, "Search lists", Modifier.weight(1f), KeyboardOptions(imeAction = ImeAction.Search))
                    }
                }
            }
            val found = h.lists
            if (error != null) item(span = wide) {
                Column(Modifier.padding(20.dp), Arrangement.spacedBy(16.dp), Alignment.CenterHorizontally) {
                    Drip(100.dp, Mood.Cry)
                    Title(error!!, size = 21, align = TextAlign.Center)
                    Btn("Try again") { tries++ }
                }
            } else if (found == null) item(span = wide) { Box(Modifier.padding(40.dp), Alignment.Center) { Bobbing(72, Mood.Wow) } }
            else {
                if (found.isEmpty()) item(span = wide) {
                    Column(Modifier.padding(20.dp), Arrangement.spacedBy(12.dp), Alignment.CenterHorizontally) {
                        Drip(90.dp, Mood.Cry)
                        Body(if (h.search.isEmpty()) "No lists yet. Make the first one." else "Nobody has ranked \"${h.search}\" yet.", align = TextAlign.Center)
                    }
                }
                items(found, key = { it.id }) { ListTile(it) { m.open(Screen.List(it.id)) } }
                if (h.more) item(span = wide) {
                    Btn("More lists", look = Look.Quiet) {
                        if (!busy) scope.launch {
                            busy = true
                            val asked = h.showing
                            try {
                                val p = m.api.lists(h.sort, h.search, h.page + 1)
                                // The search may have changed while this was loading.
                                if (h.showing == asked) {
                                    h.page++
                                    h.lists = (found + p.lists).distinctBy { it.id }
                                    h.more = p.more
                                }
                            } catch (e: Exception) { error = e.say() } finally { busy = false }
                        }
                    }
                }
            }
        }
    }
}

@Composable
internal fun ListTile(l: ListCard, onClick: () -> Unit) {
    val (color, edge) = C.poster(l.id)
    Chunky(onClick, Modifier.fillMaxWidth(), color, edge, outline = false, radius = 26.dp) {
        Column(Modifier.fillMaxWidth().padding(12.dp, 10.dp, 12.dp, 14.dp)) {
            Fan(l.items)
            Title(l.title, Modifier.padding(top = 8.dp, bottom = 4.dp).heightIn(min = 44.dp), 19, Color.White)
            Body("${l.count} item${if (l.count == 1) "" else "s"}${if (l.players > 0) " · ${l.players} played" else ""}", size = 14, color = Color.White)
        }
    }
}

/** The one list everybody plays today. */
@Composable
private fun DailyCard(m: AppModel, d: Daily, onError: (String) -> Unit) {
    val (color, edge) = C.poster(d.list.id)
    val scope = rememberCoroutineScope()
    var busy by remember { mutableStateOf(false) }
    val minutes = remember(d) { Duration.between(Instant.now(), Instant.parse(d.endsAt)).toMinutes().coerceAtLeast(0) }
    Box(Modifier.fillMaxWidth().padding(bottom = 7.dp).drawBehind { drawRoundRect(edge, Offset(0f, 7.dp.toPx()), size, CornerRadius(32.dp.toPx())) }.clip(RoundedCornerShape(32.dp)).background(color)) {
        BoxWithConstraints(Modifier.fillMaxWidth()) {
            val wide = maxWidth > 600.dp
            Rays(edge.copy(alpha = .6f), Modifier.matchParentSize(), if (wide) Offset(.76f, .5f) else Offset(.5f, .3f))
            if (wide) Fan(d.list.items, Modifier.align(Alignment.CenterEnd).padding(end = 40.dp).width(380.dp))
            Column(Modifier.padding(if (wide) 40.dp else 22.dp, if (wide) 44.dp else 16.dp, 22.dp, if (wide) 48.dp else 24.dp)) {
                if (!wide) Fan(d.list.items, Modifier.align(Alignment.CenterHorizontally).widthIn(max = 270.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
                    Title("Today's drop", size = 20, color = Color.White)
                    Box(Modifier.clip(CircleShape).background(Color.White).padding(12.dp, 3.dp)) { Title(if (minutes >= 60) "${minutes / 60}h ${minutes % 60}m left" else "${minutes}m left", size = 15, color = C.ink) }
                }
                Title(d.list.title, Modifier.padding(vertical = 10.dp), 36, Color.White)
                Body(if (d.playersToday > 1) "${d.playersToday} people ranked it today" else "One list a day, the same for everyone", color = Color.White)
                Row(Modifier.padding(top = 18.dp), Arrangement.spacedBy(14.dp), Alignment.CenterVertically) {
                    Btn(if (d.played != null) "See your result" else "Play today's list", look = Look.Sun, enabled = !busy) {
                        if (d.played != null) m.open(Screen.Result(d.played)) else {
                            busy = true
                            scope.launch { try { m.play(m.api.list(d.list.id), null) } catch (e: Exception) { onError(e.say()) } finally { busy = false } }
                        }
                    }
                    if (d.streak > 0) Row(verticalAlignment = Alignment.CenterVertically) { Icon3D("🔥", Modifier.size(44.dp)); Title("${d.streak} day${if (d.streak == 1) "" else "s"}", size = 19, color = Color.White) }
                }
            }
        }
    }
}

// --- one list --------------------------------------------------------------------------------

@Composable
private fun ListScreen(m: AppModel, s: Screen.List) {
    val context = LocalContext.current
    Loader(s.id, { m.api.list(s.id) }, m) { l ->
        val order = l.crowd ?: l.items.indices.toList()
        PosterPage(m, l.id, {
            if (s.new) Tag("It's live! Play it first, then send it around.", Modifier.padding(top = 20.dp), 17)
            Fan(order.map { l.items[it] }, Modifier.widthIn(max = 330.dp))
            Title(l.title, size = 40, color = Color.White, align = TextAlign.Center)
            Body("by ${l.author} · ${l.items.size} items · ${if (l.players > 0) "${l.players} played" else "be the first to play"}", Modifier.padding(vertical = 10.dp), color = Color.White, align = TextAlign.Center)
            Row(Modifier.padding(top = 10.dp).widthIn(max = 440.dp), Arrangement.spacedBy(12.dp)) {
                Btn("Play", Modifier.weight(1f), Look.Sun) { m.play(l, null) }
                StartParty(m, l.id, "Play together", Modifier.weight(1.2f), Look.Quiet)
            }
            Box(Modifier.padding(top = 12.dp)) {
                Btn("Share list", look = Look.Glass, small = true) { shareText(context, "${l.title}: what's your number one? ${BuildConfig.BASE_URL}/l/${l.id}") }
            }
        }) {
            Title(if (l.crowd != null) "The crowd's ranking" else "What's in it", Modifier.padding(top = 10.dp, bottom = 4.dp), 24)
            if (l.crowd != null) Body("Play before you peek, if you can.", Modifier.padding(bottom = 6.dp), 15, C.muted)
            order.forEachIndexed { pos, k -> ItemRow(l.items[k], l.items[k].name, number = if (l.crowd != null) pos + 1 else null) }
            Title("Games in this list", Modifier.padding(top = 26.dp, bottom = 12.dp), 24)
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                for (g in l.games) Row(Modifier.clip(RoundedCornerShape(16.dp)).background(C.soft).padding(6.dp, 4.dp, 14.dp, 4.dp), Arrangement.spacedBy(6.dp), Alignment.CenterVertically) { Icon3D(GAME_INFO.getValue(g).icon, Modifier.size(36.dp)); Body(GAME_INFO.getValue(g).name, size = 16) }
            }
            Safety(m, l.id, l.authorId, l.author)
            Box(Modifier.height(24.dp))
        }
    }
}

// --- making a list ---------------------------------------------------------------------------

@Composable
private fun Create(m: AppModel) {
    val d = m.draft
    val uris = LocalUriHandler.current
    var targetId by rememberSaveable { mutableStateOf<String?>(null) }
    val target = d.items.find { it.id == targetId }
    val one = rememberLauncherForActivityResult(PickVisualMedia()) { uri: Uri? -> d.items.find { it.id == targetId }?.let { t -> uri?.let { m.upload(t, it) } } }
    val many = rememberLauncherForActivityResult(PickMultipleVisualMedia(MAX_ITEMS)) { m.drop(it) }
    Page(m) {
        Title("Make a list worth fighting over", size = 34)
        Title("Title", Modifier.padding(top = 20.dp, bottom = 8.dp), 19)
        Field(d.title, { d.title = it.take(60) }, "Best pizza toppings", keys = KeyboardOptions(KeyboardCapitalization.Sentences, imeAction = ImeAction.Next))
        Row(Modifier.padding(top = 22.dp, bottom = 8.dp), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
            Title("Items", size = 19)
            Body("${d.items.size} of $MAX_ITEMS", size = 14, color = C.muted)
        }
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
            // Not single-line, so that pasting a whole list keeps its line breaks.
            Field(d.text, { if ('\n' in it) m.add(it) else d.text = it }, "Pineapple", Modifier.weight(1f), KeyboardOptions(KeyboardCapitalization.Sentences, imeAction = ImeAction.Done), KeyboardActions { m.add(d.text) }, single = false)
            Btn("Add", small = true, enabled = d.text.isNotBlank() && d.items.size < MAX_ITEMS) { m.add(d.text) }
        }
        Btn("Add photos", Modifier.fillMaxWidth().padding(top = 10.dp), Look.Quiet, d.items.size < MAX_ITEMS, small = true) { many.launch(PickVisualMediaRequest(PickVisualMedia.ImageOnly)) }
        Body("Type a name and we'll find a sticker or logo for it. Or add photos, as many as you like, and we'll cut them out. You can paste a whole list, one per line.", Modifier.padding(vertical = 10.dp), 15, C.muted)
        val both = d.items.filter { it.looks?.cut != null }
        if (both.size > 1) Choice("All cut out", "All as photos", both.all { it.image == it.looks?.cut }, both.all { it.image == it.looks?.photo }, Modifier.padding(bottom = 10.dp)) { cut -> both.forEach { x -> x.image = x.looks?.run { if (cut) this.cut else photo } } }
        for (row in d.items.chunked(3)) Row(Modifier.padding(bottom = 10.dp).height(IntrinsicSize.Max), Arrangement.spacedBy(10.dp)) {
            for (x in row) Box(Modifier.weight(1f).fillMaxHeight().clip(RoundedCornerShape(22.dp)).background(C.soft)) {
                val label = x.name.ifEmpty { "this picture" }
                Column(Modifier.fillMaxWidth().clickable(role = Role.Button) { targetId = x.id }.semantics { contentDescription = "Change $label" }.padding(10.dp, 14.dp, 10.dp, 12.dp), Arrangement.spacedBy(4.dp), Alignment.CenterHorizontally) {
                    DraftSticker(x, Modifier.padding(top = 14.dp).fillMaxWidth(.84f))
                    if (x.name.isEmpty()) Box(Modifier.clip(RoundedCornerShape(10.dp)).background(C.blue).padding(10.dp, 3.dp)) { Body("Name it", size = 15, color = Color.White, bold = true) }
                    else Body(x.name, size = 15, align = TextAlign.Center)
                }
                Box(Modifier.align(Alignment.TopEnd)) { Cross("Remove $label") { d.items.remove(x) } }
            }
            repeat(3 - row.size) { Box(Modifier.weight(1f)) }
        }
        if (target != null) key(target.id) {
            var name by rememberSaveable { mutableStateOf(target.name) }
            // After one nameless picture comes the next, so a whole batch is named in one go.
            val next = d.items.find { it.name.isEmpty() && it.id != target.id }
            val done = { m.rename(target, name); targetId = if (target.name.isEmpty()) null else next?.id }
            AlertDialog(
                { m.rename(target, name); targetId = null }, containerColor = C.card,
                confirmButton = { Btn(if (next != null && name.isNotBlank()) "Next" else "Done", small = true, onClick = done) },
                text = {
                    Column(Modifier.verticalScroll(rememberScrollState()), Arrangement.spacedBy(12.dp), Alignment.CenterHorizontally) {
                        DraftSticker(target, Modifier.size(150.dp))
                        val looks = target.looks
                        if (looks?.cut != null) Choice("Cut out", "Photo", target.image == looks.cut, target.image == looks.photo) { target.image = if (it) looks.cut else looks.photo }
                        Field(name, { name = it.take(40) }, "Name it", keys = KeyboardOptions(KeyboardCapitalization.Words, imeAction = if (next != null) ImeAction.Next else ImeAction.Done), actions = KeyboardActions { done() })
                        Row(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
                            Btn(if (looks != null) "New photo" else "Photo", look = Look.Quiet, small = true, enabled = !target.busy) { m.rename(target, name); one.launch(PickVisualMediaRequest(PickVisualMedia.ImageOnly)) }
                            Field("", { typed -> Draft.emojiIn(typed)?.let { target.emoji = it; target.image = null; target.looks = null; target.mine = true } }, "Emoji", Modifier.weight(1f))
                        }
                    }
                },
            )
        }
        Title("Games", Modifier.padding(top = 20.dp), 19)
        Body("Players get a mix of the ones you pick. More variety gives sharper rankings.", Modifier.padding(vertical = 8.dp), 15, C.muted)
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            for (g in GAMES) {
                val info = GAME_INFO.getValue(g)
                val on = g in d.games
                Row(
                    Modifier.fillMaxWidth().alpha(if (on) 1f else .6f).clip(RoundedCornerShape(16.dp)).background(if (on) C.soft else C.bg).border(2.dp, if (on) C.blue else C.line, RoundedCornerShape(16.dp))
                        .clickable(role = Role.Checkbox) { if (on) d.games.remove(g) else d.games.add(g) }.semantics { stateDescription = if (on) "On" else "Off" }.padding(8.dp, 6.dp),
                    Arrangement.spacedBy(12.dp), Alignment.CenterVertically,
                ) {
                    Icon3D(info.icon, Modifier.size(52.dp))
                    Column { Body(info.name, size = 16, bold = true); Body(info.blurb, size = 14, color = C.muted) }
                }
            }
        }
        d.error?.let { Body(it, Modifier.padding(top = 16.dp), color = C.bad) }
        val twice = d.items.groupBy { it.name.trim().lowercase() }.values.find { it.size > 1 }?.first()?.name
        val missing = when {
            d.title.trim().length < 3 -> "Add a title"
            d.items.size < MIN_ITEMS -> "Add ${MIN_ITEMS - d.items.size} more"
            d.items.any { it.name.isBlank() } -> "Name every picture"
            twice != null -> "\"$twice\" is in there twice"
            d.games.isEmpty() -> "Pick a game"
            else -> null
        }
        Btn(if (d.busy) "Publishing…" else missing ?: "Publish list", Modifier.fillMaxWidth().padding(top = 24.dp), enabled = missing == null && !d.busy && d.items.none { it.busy }) { m.publish() }
        Link("Lists are public. By publishing you agree to the terms.", Modifier.fillMaxWidth()) { uris.openUri("${BuildConfig.BASE_URL}/terms") }
    }
}

/** An item while the list is being made. An upload shows the picture itself until its sticker is ready. */
@Composable
private fun DraftSticker(x: DraftItem, modifier: Modifier) = Box(modifier.aspectRatio(1f), Alignment.Center) {
    val local = x.preview
    if (local == null) Sticker(Item(x.name, x.emoji, x.image), Modifier.fillMaxSize())
    else {
        AsyncImage(local, null, Modifier.fillMaxSize(.94f).clip(RoundedCornerShape(20.dp)).background(Color.White).padding(4.dp).clip(RoundedCornerShape(17.dp)), contentScale = ContentScale.Crop)
        Box(Modifier.clip(RoundedCornerShape(10.dp)).background(C.ink).padding(8.dp, 3.dp)) { Body("Cutting…", size = 13, color = Color.White, bold = true) }
    }
}

/** Two looks side by side. Neither is lit when a list mixes them. */
@Composable
private fun Choice(a: String, b: String, onA: Boolean, onB: Boolean, modifier: Modifier = Modifier, pick: (first: Boolean) -> Unit) =
    Row(modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(C.soft).padding(4.dp), Arrangement.spacedBy(4.dp)) {
        for ((text, on) in listOf(a to onA, b to onB)) Box(
            Modifier.weight(1f).heightIn(min = 48.dp).clip(RoundedCornerShape(13.dp)).background(if (on) C.sun else Color.Transparent).selectable(on, role = Role.RadioButton) { pick(text == a) },
            Alignment.Center,
        ) { Title(text, size = 16, color = if (on) C.ink else C.muted) }
    }

// --- you -------------------------------------------------------------------------------------

@Composable
private fun You(m: AppModel) {
    val uris = LocalUriHandler.current
    val scope = rememberCoroutineScope()
    var version by remember { mutableIntStateOf(0) }
    Page(m) {
        Loader(version, { m.api.me() }) { me: Me ->
            var name by remember { mutableStateOf(me.user.name) }
            var note by remember { mutableStateOf("") }
            var asking by remember { mutableStateOf<ListCard?>(null) }
            var wiping by remember { mutableStateOf(false) }
            fun run(done: String, work: suspend () -> Unit) = scope.launch { note = try { work(); done } catch (e: Exception) { e.say() } }
            asking?.let { l -> Ask("Delete \"${l.title}\" and everyone's results for it?", "Delete", { asking = null }) { asking = null; run("") { m.api.deleteList(l.id); version++ } } }
            if (wiping) Ask("Delete your profile, lists, pictures and results? This can't be undone.", "Delete", { wiping = false }) { wiping = false; run("") { m.api.deleteMe(); m.back() } }
            Column {
                Row(horizontalArrangement = Arrangement.spacedBy(18.dp), verticalAlignment = Alignment.CenterVertically) {
                    Bobbing(92, Mood.Happy)
                    Column { Title(if (me.user.name == "Guest") "Hello, stranger" else "Hello, ${me.user.name}", size = 32); Body("${me.plays.size} ranked · ${me.lists.size} made", color = C.muted) }
                }
                Row(Modifier.padding(top = 18.dp), Arrangement.spacedBy(10.dp), Alignment.CenterVertically) {
                    Field(name, { name = it.take(24) }, "Your name", Modifier.weight(1f))
                    Btn("Save", small = true, enabled = name.isNotBlank()) { run("Name saved") { m.api.rename(name); version++ } }
                }
                Body(note, Modifier.padding(vertical = 6.dp), color = C.good)
                Title("Your results", Modifier.padding(top = 10.dp, bottom = 6.dp), 22)
                if (me.plays.isEmpty()) Body("Nothing yet. Pick a list and play it.", color = C.muted)
                for (p in me.plays) ItemRow(p.winner, p.title, "Winner: ${p.winner.name}", onClick = { m.open(Screen.Result(p.id)) })
                Title("Your lists", Modifier.padding(top = 24.dp, bottom = 6.dp), 22)
                if (me.lists.isEmpty()) Body("No lists yet.", color = C.muted)
                for (l in me.lists) ItemRow(l.items[0], l.title, "${l.players} played", onClick = { m.open(Screen.List(l.id)) }) { Cross("Delete ${l.title}") { asking = l } }
                Row(Modifier.fillMaxWidth().padding(top = 30.dp), Arrangement.Center) {
                    Link("Privacy") { uris.openUri("${BuildConfig.BASE_URL}/privacy") }
                    Link("Terms") { uris.openUri("${BuildConfig.BASE_URL}/terms") }
                }
                Link("Delete all my data", Modifier.fillMaxWidth(), C.bad) { wiping = true }
            }
        }
    }
}
