package com.tierdrop.app

import java.util.concurrent.TimeUnit
import kotlin.concurrent.thread
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONArray
import org.json.JSONObject

/** Someone else in the party, playing over the same API from their own account. */
class Friend(private val name: String) {
    private val http = OkHttpClient.Builder().callTimeout(10, TimeUnit.SECONDS).build()
    private var token = ""
    @Volatile var trouble: Throwable? = null
    @Volatile private var on = true
    val answered = HashSet<Int>()

    init { token = call("POST", "/session", JSONObject()).getString("token") }

    private fun call(method: String, path: String, body: JSONObject? = null): JSONObject {
        val req = Request.Builder().url("${BuildConfig.BASE_URL}/api$path").method(method, body?.toString()?.toRequestBody("application/json".toMediaType())).header("X-Tierdrop-App", "1")
        if (token.isNotEmpty()) req.header("Authorization", "Bearer $token")
        return http.newCall(req.build()).execute().use { res -> val text = res.body.string(); check(res.isSuccessful) { "$method $path: ${res.code} $text" }; JSONObject(text) }
    }

    fun open(): String {
        val list = call("GET", "/lists?sort=hot").getJSONArray("lists").getJSONObject(0).getString("id")
        return call("POST", "/parties", JSONObject().put("listId", list).put("name", name)).getString("code")
    }
    fun join(code: String) { call("POST", "/parties/$code/join", JSONObject().put("name", name)) }
    fun host(code: String, what: String) { call("POST", "/parties/$code/host", JSONObject().put("do", what)) }
    fun players(code: String) = call("GET", "/parties/$code").getJSONArray("players").length()

    /** Polls and answers until [stop], taking [slow] ms to think. */
    fun play(code: String, slow: Long) = thread {
        try {
            while (on) {
                val p = call("GET", "/parties/$code")
                val n = p.getInt("n")
                if (p.getString("phase") == "play" && answered.add(n)) {
                    Thread.sleep(slow)
                    val q = p.getJSONObject("question")
                    val a = when (q.getString("g")) {
                        "tug" -> listOf(60); "best" -> listOf(1, 0); "slot" -> listOf(2); "tier" -> listOf(3); "blitz" -> listOf(1, 900)
                        "king" -> List(q.getJSONArray("i").length() - 1) { 1 }; "blind" -> listOf(4, 3, 2, 1, 0); else -> listOf(1)
                    }
                    // Too late is fine: that is what happens to people too.
                    runCatching { call("POST", "/parties/$code/answer", JSONObject().put("n", n).put("a", JSONArray(a))) }
                }
                if (p.getString("phase") == "lobby") answered.clear()
                Thread.sleep(400)
            }
        } catch (e: Throwable) { trouble = e }
    }
    fun stop() { on = false }
}
