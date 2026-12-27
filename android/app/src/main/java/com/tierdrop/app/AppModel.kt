package com.tierdrop.app

import android.app.Application
import android.net.Uri
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import androidx.core.content.edit
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.viewModelScope
import com.tierdrop.app.engine.FINAL
import com.tierdrop.app.engine.GAMES
import com.tierdrop.app.engine.MAX_ITEMS
import com.tierdrop.app.engine.Question
import com.tierdrop.app.engine.Rng
import com.tierdrop.app.engine.Round
import com.tierdrop.app.engine.next
import com.tierdrop.app.engine.progress
import java.util.UUID
import kotlin.math.abs
import kotlin.random.Random
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Semaphore
import kotlinx.coroutines.sync.withPermit
import kotlinx.serialization.Serializable
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json

sealed interface Screen {
    data object Welcome : Screen
    data object Home : Screen
    data object Create : Screen
    data object You : Screen
    data class List(val id: String, val new: Boolean = false) : Screen
    data class Play(val game: Game) : Screen
    data class Party(val code: String) : Screen
    data class Result(val id: String, val fresh: Boolean = false) : Screen
}

/** Holds the screen stack and anything that must survive rotation. */
class AppModel(app: Application, saved: SavedStateHandle) : AndroidViewModel(app) {
    val api = (app as TierdropApp).api
    val sounds = (app as TierdropApp).sounds
    private val settings = app.getSharedPreferences("settings", Application.MODE_PRIVATE)
    val stack = mutableStateListOf<Screen>(if (settings.getBoolean("welcomed", false)) Screen.Home else Screen.Welcome)
    val home = HomeState()
    val draft = Draft()
    private val drafts = app.getSharedPreferences("draft", Application.MODE_PRIVATE)

    init {
        // Android may close the app while an invitation is being sent. The party is still there afterwards.
        saved.get<String>("party")?.let { stack.add(Screen.Party(it)) }
        viewModelScope.launch { snapshotFlow { stack.filterIsInstance<Screen.Party>().lastOrNull()?.code }.collect { saved["party"] = it } }
        // An unfinished list survives the app being closed.
        drafts.getString("json", null)?.let { saved -> runCatching { draft.restore(Json.decodeFromString<SavedDraft>(saved)) } }
        viewModelScope.launch { snapshotFlow { draft.save() }.collect { drafts.edit { putString("json", Json.encodeToString(it)) } } }
    }

    fun open(s: Screen) {
        // A shared link or an invitation comes first: whoever follows one already knows what they came for.
        if (stack.first() == Screen.Welcome) welcomed()
        if (stack.last() != s) stack.add(s)
    }

    /** The introduction was finished or skipped, so it doesn't come up by itself again. */
    fun welcomed() {
        settings.edit { putBoolean("welcomed", true) }
        if (stack.first() == Screen.Welcome) stack[0] = Screen.Home else if (stack.last() == Screen.Welcome) back()
    }

    fun replace(s: Screen) { stack[stack.lastIndex] = s }
    fun back() { if (stack.size > 1) stack.removeAt(stack.lastIndex) }

    /** Opens a shared link: /l/<list> or /r/<result>. */
    fun link(uri: Uri) {
        val (kind, id) = uri.pathSegments.takeIf { it.size >= 2 } ?: return
        when (kind) {
            "l" -> open(Screen.List(id))
            "r" -> open(Screen.Result(id))
            "p" -> join(id)
        }
    }

    fun play(list: TierList, vs: String?) {
        val game = Game(list, vs, Rng(Random.nextInt()), sounds::firstTime)
        open(Screen.Play(game))
    }

    /** The party this phone is in, kept through rotation and while looking at something else. */
    private var room: Room? = null
    fun room(code: String) = room?.takeIf { it.code == code } ?: Room(code).also { room = it }

    /** Opens the party with this code. Whether it exists shows there. */
    fun join(code: String) {
        val tidy = code.uppercase().filter { it in 'A'..'Z' }
        if (tidy.length == 4) open(Screen.Party(tidy))
    }

    /** Keeps [r] up to date until cancelled. The server moves the party on; this just asks how it's going. */
    fun follow(r: Room) = viewModelScope.launch {
        var misses = 0
        while (true) {
            val wait = try {
                r.show(r.turn()) { api.party(r.code) }
                misses = 0
                r.lost = false
                val p = r.party!!
                // Asks again right when the card should be over, so everyone moves on together.
                when { p.you == null || p.phase == "end" -> 2500L; p.phase == "lobby" -> 1300L; else -> (p.left + 60).coerceIn(400L, 1000L) }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                if ((e as? ApiException)?.status == 404) { r.gone = true; return@launch }
                if (r.party == null && misses == 0) r.error = e.say()
                if (++misses > 1) r.lost = true
                2000L
            }
            delay(wait)
        }
    }

    /** Does something in the party and shows the outcome right away. */
    fun act(r: Room, done: (Boolean) -> Unit = {}, work: suspend () -> Party) = viewModelScope.launch {
        r.error = null
        r.busy = true
        val ok = try { r.show(r.turn(), work); true } catch (e: Exception) { r.error = e.say(); false }
        r.busy = false
        done(ok)
    }

    fun answer(r: Room, n: Int, a: kotlin.collections.List<Int>) {
        val p = r.party ?: return
        if (p.phase != "play" || p.n != n || r.mine == n) return
        r.mine = n
        r.failed = false
        viewModelScope.launch {
            // One more go on a bad connection. After that the card is lost, but the party goes on.
            for (attempt in 0..1) try { r.show(r.turn()) { api.answerParty(r.code, n, a) }; return@launch } catch (e: CancellationException) { throw e } catch (e: Exception) { delay(700) }
            if (r.mine == n) r.failed = true
        }
    }

    fun leave(r: Room) {
        viewModelScope.launch { try { api.leaveParty(r.code) } catch (e: ApiException) { /* The others stop waiting after a few seconds anyway. */ } }
        room = null
        back()
    }

    /** [card] must be the one in play: a card that is being covered can still have a timer running. */
    fun answer(game: Game, card: Game.Card, a: kotlin.collections.List<Int>) {
        val q = card.q ?: return
        if (game.locked || card !== game.cards.last()) return
        game.locked = true
        val round = Round(q.g, q.i, a)
        game.rounds += round
        game.progress = progress(game.list.items.size, game.rounds).toFloat()
        viewModelScope.launch {
            val reply = game.react(round)
            if (reply != null) {
                delay(260)
                game.say = reply
                sounds.play(when (reply.mood) { Mood.Wow -> "hot"; Mood.Cry -> "slow"; else -> "tap" })
            }
            delay(if (reply != null) 1500 else if (round.g == "king") 1400 else 750)
            game.say = null
            game.deal()
            sounds.play("swoosh")
            game.locked = false
            if (game.question == null) save(game)
        }
    }

    fun save(game: Game) {
        game.error = null
        viewModelScope.launch {
            try {
                val id = api.play(game.list.id, game.rounds.toList(), game.vs)
                if (stack.lastOrNull() == Screen.Play(game)) replace(Screen.Result(id, fresh = true))
            } catch (e: Exception) {
                game.error = e.say()
            }
        }
    }

    /** Adds pasted or typed items, then finds a sticker or logo for each one that came without. */
    fun add(raw: String) = fill(draft.add(raw))

    fun rename(item: DraftItem, name: String) {
        if (name.isBlank() || name.trim() == item.name) return
        item.name = name.trim()
        if (!item.mine) { item.emoji = null; fill(listOf(item)) }
    }

    private fun fill(fresh: List<DraftItem>) {
        val plain = fresh.filter { !it.mine && it.emoji == null }.map { it to it.name }
        if (fresh.isNotEmpty()) viewModelScope.launch {
            val found = try { api.suggest(plain.map { it.second }, draft.items.mapNotNull { it.emoji }, draft.items.map { it.name }.filter { it.isNotEmpty() }) } catch (e: ApiException) { return@launch }
            plain.zip(found.emoji) { (item, name), emoji -> if (!item.mine && item.name == name && item.emoji == null) item.emoji = emoji }
            // Whether a list is about brands can change with every item, so this covers all of them.
            for (x in draft.items) if (!x.mine) x.image = found.logos[x.name]
        }
    }

    private val uploads = Semaphore(3)

    /** One new item per picture, named after its file. A picture called like an existing item goes there. */
    fun drop(uris: List<Uri>) = viewModelScope.launch {
        draft.error = null
        for (uri in uris) {
            val name = Draft.nameFrom(api.fileName(uri).orEmpty())
            val same = if (name.isEmpty()) null else draft.items.find { it.name.equals(name, ignoreCase = true) }
            if (same == null && draft.items.size >= MAX_ITEMS) break
            upload(same ?: DraftItem(name, null).also { it.mine = true; draft.items.add(it) }, uri)
        }
    }

    fun upload(item: DraftItem, uri: Uri) = viewModelScope.launch {
        item.preview = uri
        draft.error = null
        try {
            item.image = uploads.withPermit { api.upload(uri) }
            item.mine = true
        } catch (e: Exception) {
            draft.error = e.say()
            // Nothing worth keeping came of it.
            if (item.name.isEmpty() && item.image == null) draft.items.remove(item)
        } finally {
            item.preview = null
        }
    }

    fun publish() = viewModelScope.launch {
        draft.busy = true
        draft.error = null
        try {
            val id = api.create(draft.title, draft.items.map { Item(it.name, it.emoji, it.image) }, draft.games.toList())
            draft.clear()
            if (stack.last() == Screen.Create) replace(Screen.List(id, new = true))
        } catch (e: Exception) {
            draft.error = e.say()
        } finally {
            draft.busy = false
        }
    }
}

enum class Mood { Happy, Wow, Smug, Cry }
data class Say(val mood: Mood, val text: String)

/** A party as this phone knows it. */
class Room(val code: String) {
    var party by mutableStateOf<Party?>(null)
        private set
    /** The last card's outcome, which stays underneath while the next one opens. */
    var before by mutableStateOf<Party?>(null)
        private set
    var error by mutableStateOf<String?>(null)
    var lost by mutableStateOf(false)
    var gone by mutableStateOf(false)
    var busy by mutableStateOf(false)
    /** The last card answered here, and whether that answer got stuck on the way. */
    var mine by mutableStateOf(-1)
    var failed by mutableStateOf(false)
    /** Cards that opened with the game's name. */
    val intros = HashMap<Int, Boolean>()
    private var sent = 0
    private var shown = 0

    fun turn() = ++sent

    /** Shows what [work] brings back, unless something asked for later is already on screen. */
    suspend fun show(turn: Int, work: suspend () -> Party) {
        val p = work()
        if (turn < shown) return
        shown = turn
        if (p.phase == "lobby" || party?.round != p.round) { before = null; mine = -1; failed = false; intros.clear() }
        if (p.phase == "show") before = p
        party = p
    }
}

/** One run through a list. */
class Game(val list: TierList, val vs: String?, private val rand: Rng, private val firstTime: (String) -> Boolean) {
    /** One screen of the game. No question means the answers are being saved. */
    class Card(val n: Int, val q: Question?, val intro: Boolean, val share: Float?)

    val rounds = ArrayList<Round>()
    /** The card in play is last. The one before it stays underneath while the new stage opens. */
    val cards = mutableStateListOf<Card>()
    val question get() = cards.lastOrNull()?.q
    var progress by mutableStateOf(0f)
    var say by mutableStateOf<Say?>(null)
    var error by mutableStateOf<String?>(null)
    var locked = false

    init { deal() }

    fun deal() {
        val q = next(list.items.size, list.games, rounds, rand)
        while (cards.size > 1) cards.removeAt(0)
        cards.add(Card(rounds.size, q, q != null && q.g != FINAL && firstTime(q.g), q?.let { share(it.i) }))
    }

    /** How much of the crowd picked the first of two items, or null while too few have voted. */
    private fun share(i: List<Int>): Float? {
        if (i.size != 2) return null
        val (x, y) = i
        val (_, _, wins, n) = list.votes.find { it[0] == minOf(x, y) && it[1] == maxOf(x, y) } ?: return null
        return if (n < 5) null else (if (x < y) wins else n - wins) / n.toFloat()
    }

    /** What the crowd thinks of a head-to-head pick. Silent until enough people have weighed in. */
    fun react(r: Round): Say? {
        if (r.g == "blitz" && r.a[0] < 0) return Say(Mood.Cry, "Too slow! That's a draw.")
        val pick = when (r.g) {
            "tug" -> if (abs(r.a[0]) < 8) return Say(Mood.Smug, "On the fence? Fair enough.") else if (r.a[0] < 0) 0 else 1
            "duel", "blitz" -> r.a[0]
            else -> return null
        }
        val first = share(r.i) ?: return null
        val share = Math.round(100f * (if (pick == 0) first else 1 - first))
        return when {
            share == 0 -> Say(Mood.Wow, "Hot take! Nobody else picked that")
            share <= 30 -> Say(Mood.Wow, "Hot take! Only $share% agree")
            share >= 70 -> Say(Mood.Happy, "$share% picked that too")
            else -> Say(Mood.Smug, "Close call: $share% are with you")
        }
    }
}

/** The home page, kept while other screens are on top of it. */
class HomeState {
    var search by mutableStateOf("")
    var sort by mutableStateOf("hot")
    var lists by mutableStateOf<List<ListCard>?>(null)
    var more by mutableStateOf(false)
    var page = 0
    var daily by mutableStateOf<Daily?>(null)
    /** What [lists] answers, so that coming back doesn't load it again. */
    var showing: String? = null
}

@Serializable
class SavedItem(val name: String, val emoji: String? = null, val image: String? = null, val mine: Boolean = true)

@Serializable
class SavedDraft(val title: String, val items: List<SavedItem>, val games: List<String>)

class DraftItem(name: String, emoji: String?) {
    val id = UUID.randomUUID().toString()
    var name by mutableStateOf(name)
    var emoji by mutableStateOf(emoji)
    var image by mutableStateOf<String?>(null)
    /** The maker chose this picture, so suggestions leave it alone. */
    var mine by mutableStateOf(emoji != null)
    /** The picture on this phone, while the server makes a sticker of it. */
    var preview by mutableStateOf<Uri?>(null)
    val busy get() = preview != null
}

class Draft {
    var title by mutableStateOf("")
    var text by mutableStateOf("")
    val items = mutableStateListOf<DraftItem>()
    val games = mutableStateListOf<String>().apply { addAll(GAMES) }
    var busy by mutableStateOf(false)
    var error by mutableStateOf<String?>(null)

    /** Adds one item per line. A leading emoji becomes the item's picture. */
    fun add(raw: String): List<DraftItem> {
        val before = items.size
        for (line in raw.lines()) {
            val item = parse(line) ?: continue
            if (items.size < MAX_ITEMS && items.none { it.name.equals(item.name, ignoreCase = true) }) items.add(item)
        }
        text = ""
        return items.drop(before)
    }

    fun save() = SavedDraft(title, items.map { SavedItem(it.name, it.emoji, it.image, it.mine) }, games.toList())

    fun restore(d: SavedDraft) {
        title = d.title
        items.addAll(d.items.filter { it.name.isNotEmpty() || it.image != null }.map { x -> DraftItem(x.name, x.emoji).apply { image = x.image; mine = x.mine } })
        games.clear()
        games.addAll(d.games.filter { it in GAMES })
    }

    fun clear() {
        title = ""
        text = ""
        items.clear()
        games.clear()
        games.addAll(GAMES)
    }

    companion object {
        private val BULLET = Regex("""^\s*(?:[-*•]|\d+[.)])\s+""")
        private const val PICTO = """(?:[\x{1F000}-\x{1FAFF}\x{2600}-\x{27BF}\x{2300}-\x{23FF}\x{2B00}-\x{2BFF}\x{2190}-\x{21FF}](?:\x{FE0F}|[\x{1F3FB}-\x{1F3FF}])?)"""
        private val EMOJI = Regex("""^([\x{1F1E6}-\x{1F1FF}]{2}|$PICTO(?:\x{200D}$PICTO)*)\s*""")

        private val NOISE = Regex("""\b(\d{2,4}x\d{2,4}|logo|icon|copy|final|png|jpe?g|hd|4k|wallpaper)\b|\(\d+\)""", RegexOption.IGNORE_CASE)
        private val CAMERA = Regex("""^(img|dsc|dcim|pxl|mvimg|image|photo|picture|screen ?shot|whatsapp|signal|unnamed|download|untitled|received|fb)\b""", RegexOption.IGNORE_CASE)
        private val HASH = Regex("""\b(?=\w*\d)[0-9a-f]{8,}\b""", RegexOption.IGNORE_CASE)

        /** "pedro-pascal_1200x800.jpg" says who it is. "IMG_4032.jpg" doesn't. */
        fun nameFrom(file: String): String {
            val s = file.replace(Regex("""\.\w+$"""), "").replace(Regex("""[_\-.+]+"""), " ").replace(NOISE, " ").replace(Regex("""\s+"""), " ").trim()
            if (!Regex("""\p{L}{2}""").containsMatchIn(s) || CAMERA.containsMatchIn(s) || HASH.containsMatchIn(s)) return ""
            return s.take(40).trim().split(" ").joinToString(" ") { w -> w.replaceFirstChar { it.uppercase() } }
        }

        fun emojiIn(text: String) = EMOJI.find(text.trim())?.groupValues?.get(1)

        fun parse(line: String): DraftItem? {
            val text = line.replace(BULLET, "").trim()
            if (text.isEmpty()) return null
            val emoji = EMOJI.find(text)?.groupValues?.get(1)
            val name = text.replace(EMOJI, "").trim().take(40)
            return DraftItem(name.ifEmpty { text.take(40) }, emoji)
        }
    }
}
