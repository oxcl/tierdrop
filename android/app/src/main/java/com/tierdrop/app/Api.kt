package com.tierdrop.app

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import android.net.Uri
import android.provider.OpenableColumns
import android.util.Log
import androidx.core.content.edit
import androidx.exifinterface.media.ExifInterface
import com.tierdrop.app.engine.Question
import com.tierdrop.app.engine.Round
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.IOException
import java.util.concurrent.TimeUnit
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable
import kotlinx.serialization.SerializationException
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import okhttp3.HttpUrl.Companion.toHttpUrl
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody
import okhttp3.RequestBody.Companion.toRequestBody

@Serializable
data class Item(val name: String, val emoji: String? = null, val image: String? = null)

@Serializable
data class ListCard(val id: String, val title: String, val items: List<Item>, val count: Int, val players: Int, val author: String)

@Serializable
data class ListPage(val lists: List<ListCard>, val more: Boolean)

@Serializable
data class TierList(
    val id: String, val title: String, val items: List<Item>, val players: Int, val author: String, val authorId: String,
    val games: List<String>, val crowd: List<Int>?, val votes: List<List<Int>>,
)

@Serializable
data class Result(
    val id: String, val name: String, val userId: String, val list: Of, val order: List<Int>, val tiers: List<Int>,
    val agree: Int?, val hotTake: HotTake?, val badge: Badge, val vs: Versus?, val grid: String,
) {
    @Serializable
    data class Of(val id: String, val title: String, val items: List<Item>, val players: Int, val author: String, val authorId: String)

    @Serializable
    data class HotTake(val item: Int, val mine: Int, val crowd: Int)

    @Serializable
    data class Badge(val title: String, val line: String)

    @Serializable
    data class Versus(val id: String, val name: String, val match: Int, val winner: Int, val order: List<Int>, val clash: Clash?)

    @Serializable
    data class Clash(val item: Int, val mine: Int, val theirs: Int)
}

/** How one party card went. */
@Serializable
data class Verdict(val mood: String, val text: String, val picks: List<Pick>) {
    @Serializable
    data class Pick(val label: String, val item: Int?, val tier: Int?, val who: List<String>)
}

@Serializable
data class PartyPlayer(val id: String, val name: String, val face: String, val here: Boolean, val done: Boolean)

/** A party's ranking. */
@Serializable
data class GroupResult(
    val id: String, val name: String, val list: Result.Of, val order: List<Int>, val tiers: List<Int>, val badge: Result.Badge, val grid: String,
    val players: List<Player>, val awards: List<Award>,
) {
    @Serializable
    data class Player(val name: String, val face: String, val sync: Int?)

    @Serializable
    data class Award(val icon: String, val title: String, val line: String)

    /** The podium, tier board and share cards are the same as for one person. */
    fun asResult() = Result(id, name, "", list, order, tiers, null, null, badge, null, grid)
}

/** A live party as the server sees it. phase = lobby, play, show or end. */
@Serializable
data class Party(
    /** [round] changes when a new one starts in the same room. */
    val code: String, val round: Int, val phase: String, val n: Int, val left: Long, val time: Long, val hostId: String, val you: String?, val list: Result.Of,
    val players: List<PartyPlayer>, val question: Question?, val verdict: Verdict?, val result: GroupResult?, val playId: String?,
)

@Serializable
private data class NewParty(val listId: String, val name: String)

@Serializable
private data class Code(val code: String)

@Serializable
private data class PartyAnswer(val n: Int, val a: List<Int>)

@Serializable
data class Daily(val list: ListCard, val endsAt: String, val playersToday: Int, val streak: Int, val played: String?)

@Serializable
private data class Today(val daily: Daily?)

@Serializable
data class Suggested(val emoji: List<String?>, val logos: Map<String, String> = emptyMap())

/** An uploaded picture as stickers. [id] is the look the server would pick, and [cut] is missing when nothing could be cut out. */
@Serializable
data class Looks(val id: String, val cut: String? = null, val photo: String)

@Serializable
private data class Names(val names: List<String>, val used: List<String>, val all: List<String>)

@Serializable
data class User(val id: String, val name: String)

@Serializable
data class PlayCard(val id: String, val title: String, val winner: Item)

@Serializable
data class Me(val user: User, val lists: List<ListCard>, val plays: List<PlayCard>)

@Serializable
private data class Session(val token: String? = null, val user: User)

@Serializable
private data class Problem(val error: String = "Something broke. Try again.")

@Serializable
private data class Made(val id: String)

@Serializable
private data class NewPlay(val listId: String, val rounds: List<Round>, val vs: String?)

@Serializable
private data class NewList(val title: String, val items: List<Item>, val games: List<String>)

class ApiException(message: String, val status: Int = 0) : Exception(message)

class Api(private val context: Context) {
    val http = OkHttpClient.Builder().callTimeout(30, TimeUnit.SECONDS).build()
    /** For a live party, where a late answer is as bad as none. */
    private val patient = http.newBuilder().callTimeout(90, TimeUnit.SECONDS).readTimeout(60, TimeUnit.SECONDS).build()
    private val quick = http.newBuilder().callTimeout(7, TimeUnit.SECONDS).build()
    private val json = Json { ignoreUnknownKeys = true }
    private val prefs = context.getSharedPreferences("session", Context.MODE_PRIVATE)
    private val signIn = Mutex()

    private var token: String?
        get() = prefs.getString("token", null)
        set(value) = prefs.edit { if (value == null) clear() else putString("token", value) }

    /** This player's id, to recognise their own results. */
    var userId: String?
        get() = prefs.getString("user", null)
        private set(value) = prefs.edit { putString("user", value) }

    /** The name they last played under, to fill in for them. */
    var userName: String?
        get() = prefs.getString("name", null)
        private set(value) = prefs.edit { putString("name", value) }

    suspend fun lists(sort: String, search: String, page: Int) = get<ListPage>("/lists", "sort" to sort, "q" to search, "page" to "$page")
    suspend fun list(id: String) = get<TierList>("/lists/$id")
    suspend fun result(id: String) = get<Result>("/plays/$id")
    suspend fun daily(): Daily? = get<Today>("/daily").daily
    /** Emoji for [names]. When [all] names together look like brands, logos too. */
    suspend fun suggest(names: List<String>, used: List<String>, all: List<String>): Suggested = send("POST", "/emoji", Names(names, used, all))
    suspend fun me(): Me = signedIn { get("/me") }
    suspend fun rename(name: String) { signedIn { send<Unit, _>("PATCH", "/me", mapOf("name" to name)) }; userName = name.trim() }
    suspend fun startParty(listId: String, name: String): String = signedIn { send<Code, _>("POST", "/parties", NewParty(listId, name)).code }.also { userName = name.trim() }
    suspend fun party(code: String): Party = get("/parties/$code")
    suspend fun joinParty(code: String, name: String): Party = signedIn { send<Party, _>("POST", "/parties/$code/join", mapOf("name" to name)) }.also { userName = name.trim() }
    suspend fun answerParty(code: String, n: Int, a: List<Int>): Party = signedIn { send("POST", "/parties/$code/answer", PartyAnswer(n, a)) }
    /** [what] = start, again, list or kick. */
    suspend fun hostParty(code: String, what: String, vararg more: Pair<String, String>): Party = signedIn { send("POST", "/parties/$code/host", mapOf("do" to what, *more)) }
    suspend fun leaveParty(code: String) { signedIn { send<Unit, _>("POST", "/parties/$code/leave", emptyMap<String, String>()) } }
    suspend fun play(listId: String, rounds: List<Round>, vs: String?): String = signedIn { send<Made, _>("POST", "/plays", NewPlay(listId, rounds, vs)).id }
    suspend fun create(title: String, items: List<Item>, games: List<String>): String = signedIn { send<Made, _>("POST", "/lists", NewList(title, items, games)).id }
    suspend fun deleteList(id: String) { signedIn { call<Unit>("DELETE", "/lists/$id", null) } }
    suspend fun report(kind: String, id: String, reason: String) { signedIn { send<Unit, _>("POST", "/reports", mapOf("kind" to kind, "id" to id, "reason" to reason)) } }
    suspend fun block(id: String) { signedIn { send<Unit, _>("POST", "/blocks", mapOf("id" to id)) } }
    suspend fun deleteMe() {
        signedIn { call<Unit>("DELETE", "/me", null) }
        token = null
    }

    suspend fun upload(uri: Uri): Looks {
        val (bytes, type) = withContext(Dispatchers.IO) { shrink(uri) }
        return signedIn { call("POST", "/images", bytes.toRequestBody(type.toMediaType())) }
    }

    /** What the picture's file is called, or null. */
    suspend fun fileName(uri: Uri): String? = withContext(Dispatchers.IO) {
        runCatching { context.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { if (it.moveToFirst()) it.getString(0) else null } }.getOrNull() ?: uri.lastPathSegment
    }

    /** A share picture. [page] is r/<result> or g/<group>. [name] is the signature on it, so a new name fetches a new picture. */
    fun cardUrl(page: String, kind: String, name: String) = "${BuildConfig.BASE_URL}/$page/card".toHttpUrl().newBuilder().addQueryParameter("c", kind).addQueryParameter("v", name).build().toString()

    /** Downloads the share picture into the cache folder that FileProvider exposes. */
    suspend fun card(page: String, kind: String, name: String): File = request {
        val url = cardUrl(page, kind, name)
        http.newCall(Request(url.toHttpUrl())).execute().use { res ->
            if (!res.isSuccessful) throw ApiException("Couldn't make the picture. Try again.", res.code)
            val dir = File(context.cacheDir, "shared").apply { mkdirs() }
            File(dir, "tierdrop.png").apply { outputStream().use { res.body.byteStream().copyTo(it) } }
        }
    }

    private suspend fun <T> signedIn(work: suspend () -> T): T {
        if (token == null) newSession(null)
        val used = token
        return try {
            work()
        } catch (e: ApiException) {
            if (e.status != 401) throw e
            newSession(used)
            work()
        }
    }

    /** [stale] is the token that failed, so that parallel calls don't each start a session. */
    private suspend fun newSession(stale: String?) = signIn.withLock {
        if (token != stale) return@withLock
        token = null
        val s = send<Session, _>("POST", "/session", emptyMap<String, String>())
        token = s.token
        userId = s.user.id
    }

    private suspend inline fun <reified T> get(path: String, vararg query: Pair<String, String>): T = call("GET", path, null, *query)

    private suspend inline fun <reified T, reified B> send(method: String, path: String, body: B): T =
        call(method, path, json.encodeToString(body).toRequestBody("application/json".toMediaType()))

    @Suppress("UNCHECKED_CAST")
    private suspend inline fun <reified T> call(method: String, path: String, body: RequestBody?, vararg query: Pair<String, String>): T {
        val text = request {
            val url = "${BuildConfig.BASE_URL}/api$path".toHttpUrl().newBuilder().apply { query.forEach { (k, v) -> addQueryParameter(k, v) } }.build()
            val req = Request.Builder().url(url).method(method, body).header("X-Tierdrop-App", "1")
            token?.let { req.header("Authorization", "Bearer $it") }
            (if (path.startsWith("/parties/")) quick else if (path == "/images") patient else http).newCall(req.build()).execute().use { res ->
                val text = res.body.string()
                if (!res.isSuccessful) throw ApiException(runCatching { json.decodeFromString<Problem>(text) }.getOrDefault(Problem()).error, res.code)
                text
            }
        }
        return if (T::class == Unit::class) Unit as T else json.decodeFromString(text)
    }

    private suspend fun <T> request(work: () -> T): T = withContext(Dispatchers.IO) {
        try {
            work()
        } catch (e: IOException) {
            Log.w("Tierdrop", "Request failed", e)
            throw ApiException("Can't reach Tierdrop. Check your connection and try again.")
        }
    }

    /** At most 1024 px in its own shape, re-encoded: quick to send, and location data in the photo is gone. See-through parts stay. */
    private fun shrink(uri: Uri): Pair<ByteArray, String> {
        val open = { context.contentResolver.openInputStream(uri) ?: throw ApiException("That picture didn't load.") }
        val size = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        open().use { BitmapFactory.decodeStream(it, null, size) }
        val long = maxOf(size.outWidth, size.outHeight)
        if (long <= 0) throw ApiException("That file isn't a picture we can read.")
        val load = BitmapFactory.Options().apply { inSampleSize = maxOf(1, Integer.highestOneBit(long / 1024)) }
        val raw = open().use { BitmapFactory.decodeStream(it, null, load) } ?: throw ApiException("That picture didn't load.")
        val turn = open().use { ExifInterface(it).rotationDegrees }
        val scale = minOf(1f, 1024f / maxOf(raw.width, raw.height))
        val m = Matrix().apply { postScale(scale, scale); postRotate(turn.toFloat()) }
        val bitmap = Bitmap.createBitmap(raw, 0, 0, raw.width, raw.height, m, true)
        val clear = bitmap.hasAlpha() && IntArray(bitmap.width * bitmap.height).also { bitmap.getPixels(it, 0, bitmap.width, 0, 0, bitmap.width, bitmap.height) }.any { it ushr 24 < 250 }
        val out = ByteArrayOutputStream()
        bitmap.compress(if (clear) Bitmap.CompressFormat.PNG else Bitmap.CompressFormat.JPEG, 90, out)
        return out.toByteArray() to if (clear) "image/png" else "image/jpeg"
    }
}

/** A message for people, whatever went wrong. */
fun Throwable.say(): String = when (this) {
    is CancellationException -> throw this
    is ApiException -> message!!
    is SerializationException -> "This version of the app is out of date. Please update it."
    else -> "Something broke. Try again."
}
