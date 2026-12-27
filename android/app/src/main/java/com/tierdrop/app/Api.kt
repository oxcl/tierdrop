package com.tierdrop.app

import android.content.Context
import android.util.Log
import androidx.core.content.edit
import java.io.File
import java.io.IOException
import java.util.concurrent.TimeUnit
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.sync.Semaphore
import kotlinx.coroutines.sync.withPermit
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
import okhttp3.Response
import okhttp3.WebSocket
import okhttp3.WebSocketListener

/** Our own sets come complete, so they can be played right away. [feed] is the front page: ours and everyone else's. */
@Serializable
data class Sets(val ours: List<PhotoSet>, val feed: List<SetCard>)

@Serializable
data class User(val id: String, val name: String)

@Serializable
data class Played(val id: String, val game: String, val set: String, val top: Pic)

@Serializable
data class Me(val user: User, val sets: List<SetCard>, val results: List<Played>)

@Serializable
private data class Session(val token: String? = null, val user: User)

@Serializable
private data class Problem(val error: String = "Something broke. Try again.")

@Serializable
private data class Made(val id: String)

@Serializable
private data class NewResult(val set: String, val game: String, val deal: List<Int>, val outcome: List<List<Int>>)

@Serializable
private data class NewSet(val title: String, val public: Boolean, val items: List<Item>) {
    @Serializable
    data class Item(val name: String, val shots: List<Sent>)

    @Serializable
    data class Sent(val id: String, val wide: Boolean)
}

class ApiException(message: String, val status: Int = 0) : Exception(message)

class Api(private val context: Context) {
    val http = OkHttpClient.Builder().callTimeout(30, TimeUnit.SECONDS).build()
    /** For tug of war. The timeout above would end it after half a minute. */
    private val line = http.newBuilder().callTimeout(0, TimeUnit.SECONDS).pingInterval(20, TimeUnit.SECONDS).build()
    val json = Json { ignoreUnknownKeys = true }
    private val prefs = context.getSharedPreferences("session", Context.MODE_PRIVATE)
    private val signIn = Mutex()

    private var token: String?
        get() = prefs.getString("token", null)
        set(value) = prefs.edit { if (value == null) clear() else putString("token", value) }

    /** This player's id, to recognise their own results. */
    var userId: String?
        get() = prefs.getString("user", null)
        private set(value) = prefs.edit { putString("user", value) }

    /** The sets, kept on the phone so the app opens with them, even offline. */
    private val shelf = File(context.filesDir, "sets.json")
    suspend fun keptSets(): Sets? = withContext(Dispatchers.IO) { runCatching { json.decodeFromString<Sets>(shelf.readText()) }.getOrNull() }
    suspend fun sets(): Sets = get<Sets>("/sets").also { withContext(Dispatchers.IO) { runCatching { shelf.writeText(json.encodeToString(it)) } } }
    suspend fun set(id: String): PhotoSet = get("/sets/$id")
    suspend fun result(id: String): Shared = get("/results/$id")
    suspend fun save(set: String, game: Game, deal: List<Int>, outcome: List<List<Int>>): Shared = signedIn { send("POST", "/results", NewResult(set, game.id, deal, outcome)) }
    suspend fun me(): Me = signedIn { get("/me") }
    suspend fun rename(name: String) { signedIn { send<Unit, _>("PATCH", "/me", mapOf("name" to name)) } }
    suspend fun deleteSet(id: String) { signedIn { call<Unit>("DELETE", "/sets/$id", null) } }
    suspend fun report(kind: String, id: String, reason: String) { signedIn { send<Unit, _>("POST", "/reports", mapOf("kind" to kind, "id" to id, "reason" to reason)) } }
    suspend fun block(id: String) { signedIn { send<Unit, _>("POST", "/blocks", mapOf("id" to id)) } }
    suspend fun deleteMe() {
        signedIn { call<Unit>("DELETE", "/me", null) }
        token = null
    }

    /** Puts a set from this phone on the website. [told] hears how many photos have been sent. */
    suspend fun publish(set: PhotoSet, everyone: Boolean, told: (Int) -> Unit): String {
        val shots = set.pics.flatMap { it.shots }.distinctBy { it.src }
        var sent = 0
        val ids = coroutineScope {
            val few = Semaphore(3)
            shots.map { s -> async {
                few.withPermit {
                    val bytes = withContext(Dispatchers.IO) { File(s.src.removePrefix("file://")).readBytes() }
                    s.src to signedIn { call<Made>("POST", "/images", bytes.toRequestBody("image/jpeg".toMediaType())).id }.also { told(++sent) }
                }
            } }.awaitAll().toMap()
        }
        return signedIn { send<Made, _>("POST", "/sets", NewSet(set.title, everyone, set.pics.map { p -> NewSet.Item(p.name, p.shots.map { NewSet.Sent(ids.getValue(it.src), it.wide) }) })).id }
    }

    /** Takes hold of a rope. Every message arrives on [heard], and null once the line is gone, with its closing code. */
    fun rope(code: String, set: String, heard: (String?, Int) -> Unit): WebSocket =
        line.newWebSocket(Request.Builder().url("${BuildConfig.BASE_URL}/tug/$code?set=$set").build(), object : WebSocketListener() {
            override fun onMessage(webSocket: WebSocket, text: String) = heard(text, 0)
            override fun onClosing(webSocket: WebSocket, code: Int, reason: String) { webSocket.close(1000, null); heard(null, code) }
            override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) = heard(null, 0)
        })

    /** Downloads the picture of a result into the cache folder that FileProvider exposes. */
    suspend fun card(id: String): File = request {
        http.newCall(Request("${BuildConfig.BASE_URL}/r/$id/card".toHttpUrl())).execute().use { res ->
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

    private suspend inline fun <reified T> get(path: String): T = call("GET", path, null)

    private suspend inline fun <reified T, reified B> send(method: String, path: String, body: B): T =
        call(method, path, json.encodeToString(body).toRequestBody("application/json".toMediaType()))

    @Suppress("UNCHECKED_CAST")
    private suspend inline fun <reified T> call(method: String, path: String, body: RequestBody?): T {
        val text = request {
            val req = Request.Builder().url("${BuildConfig.BASE_URL}/api$path").method(method, body).header("X-Tierdrop-App", "1")
            token?.let { req.header("Authorization", "Bearer $it") }
            http.newCall(req.build()).execute().use { res ->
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
}

/** A message for people, whatever went wrong. */
fun Throwable.say(): String = when (this) {
    is CancellationException -> throw this
    is ApiException -> message!!
    is SerializationException -> "This version of the app is out of date. Please update it."
    else -> "Something broke. Try again."
}
