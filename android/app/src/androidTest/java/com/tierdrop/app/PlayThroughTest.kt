package com.tierdrop.app

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.net.Uri
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.test.click
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.hasClickAction
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.isEnabled
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onFirst
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performScrollToNode
import androidx.compose.ui.test.performTextInput
import androidx.compose.ui.test.performTouchInput
import androidx.compose.ui.test.hasScrollToNodeAction
import androidx.compose.ui.test.swipeLeft
import androidx.lifecycle.ViewModelProvider
import java.io.File
import java.net.URL
import java.util.concurrent.TimeUnit
import kotlinx.coroutines.runBlocking
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.Response
import okhttp3.WebSocket
import okhttp3.WebSocketListener
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test

/** Uses the real app against a running website (see tierdrop.debugBaseUrl). Leaves screenshots in files/shots. */
class PlayThroughTest {
    @get:Rule val ui = createAndroidComposeRule<MainActivity>()

    private val m get() = ViewModelProvider(ui.activity)[AppModel::class.java]
    private fun all(x: SemanticsMatcher) = ui.onAllNodes(x)
    private fun has(x: SemanticsMatcher) = all(x).fetchSemanticsNodes().isNotEmpty()
    private fun wait(x: SemanticsMatcher) = ui.waitUntil(15_000) { has(x) }
    private fun button(t: String) = (hasText(t) or hasContentDescription(t)) and hasClickAction() and isEnabled()
    private fun tap(t: String) { wait(button(t)); all(button(t)).onFirst().performClick(); ui.waitForIdle() }
    private fun shot(name: String) {
        Thread.sleep(350)
        ui.runOnIdle {
            val v = ui.activity.window.decorView
            val b = Bitmap.createBitmap(v.width, v.height, Bitmap.Config.ARGB_8888)
            v.draw(Canvas(b))
            File(File(ui.activity.filesDir, "shots").apply { mkdirs() }, "$name.png").outputStream().use { b.compress(Bitmap.CompressFormat.PNG, 90, it) }
        }
    }
    /** One game on its own, past its title. */
    private fun start(set: String, game: Game): List<Pic> {
        ui.waitUntil(20_000) { m.ours.isNotEmpty() }
        ui.runOnUiThread { m.play(m.ours.first { it.id == set }.copy(mix = listOf(game.id))) }
        ui.waitForIdle()
        begin()
        return go.pics
    }
    private val go get() = (m.stack.last() as Screen.Play).go
    private fun begin() { ui.runOnUiThread { go.ready = true }; ui.waitForIdle() }
    /** The game is over, saved, and can be shared. */
    private fun done(name: String) { try { wait(button("Share")) } catch (e: Throwable) { shot("$name-stuck"); throw e };  shot(name); assertTrue(has(button("Again"))) }

    private val open get() = (m.stack.last() as? Screen.Open)?.set

    @Test fun home() {
        wait(hasText("Trending"))
        ui.waitUntil(20_000) { m.feed.isNotEmpty() }
        Thread.sleep(1500)
        shot("home")
        val list = all(hasScrollToNodeAction()).onFirst()
        list.performScrollToNode(hasText("New"))
        shot("home-2")
        list.performScrollToNode(hasText("Everything"))
        shot("home-3")
        // A set opens with one big button, and going back leads to the front page again.
        ui.runOnUiThread { m.show("cars") }
        ui.waitUntil(5_000) { open?.id == "cars" }
        Thread.sleep(700)
        shot("set")
        assertTrue("nobody has to choose a game", !has(hasText("Knockout")))
        tap("Play")
        assertTrue(m.stack.last() is Screen.Play)
        ui.runOnUiThread { m.back() }
        ui.waitForIdle()
        assertEquals("cars", open?.id)
        ui.runOnUiThread { m.back() }
        // Right where it was left.
        wait(hasText("Everything"))
        ui.runOnUiThread { m.open(Screen.Credits) }
        wait(hasText("CC", substring = true))
    }

    /** A set as it is: every round another game, the last one between the favourites, and one result for all of it. */
    @Test fun mix() {
        ui.waitUntil(20_000) { m.ours.isNotEmpty() }
        val set = m.ours.first { it.id == "crush" }
        assertTrue(set.games.size > 3)
        ui.runOnUiThread { m.play(set) }
        wait(hasText("Round 1 of ${set.games.size}"))
        for ((k, game) in set.games.withIndex()) {
            wait(hasText(game.title))
            shot("mix-next-$k")
            // It starts by itself.
            ui.waitUntil(5_000) { go.ready }
            assertEquals(game, go.game)
            val pics = go.pics
            finish(game, pics) { go.rounds.size > k }
            if (k < set.games.lastIndex) ui.waitUntil(5_000) { go.rounds.size == k + 1 }
        }
        done("mix-end")
        assertTrue(has(hasText("Your number one")))
        ui.onNode(hasText("Round ${set.games.size}")).performScrollTo()
        shot("mix-end-2")
    }

    /** Plays any game to its end, always liking whoever comes first. */
    private fun finish(game: Game, pics: List<Pic>, over: () -> Boolean) {
        val on = { pics.filter { has(button(it.name)) } }
        when (game) {
            Game.Last -> for (p in pics.take(pics.size / 2)) tap(p.name)
            Game.Fmk -> for ((n, three) in pics.chunked(3).withIndex()) { tap(three[0].name); tap(three[1].name); tap(if (n == pics.size / 3 - 1) "Done" else "Next three") }
            Game.Team -> { val wide = pics.size / 5; for (x in listOf(0, wide, wide * 2)) tap("${pics[x].name}, $${5 - x / wide}"); tap("That's my team") }
            Game.Smash, Game.Rated -> for ((n, _) in pics.withIndex()) { wait(hasText("${n + 1} of ${pics.size}")); tap(game.marks[n % 2].label) }
            Game.Rank -> { for (n in pics.indices) tap("${n + 1}"); tap("Lock it in") }
            Game.Mini -> { for (n in pics.indices) tap("Put in ${"SABCD"[n % 5]}"); tap("Lock it in") }
            Game.Wheel -> repeat(3) { tap("Stop"); wait(hasText("There you go")); ui.waitUntil(5_000) { over() || !has(hasText("There you go")) } }
            Game.Save, Game.Likely, Game.King, Game.Knockout -> {
                val many = if (game == Game.Save || game == Game.Likely) 4 else 2
                var turns = 0
                while (!over()) {
                    check(++turns < 40) { "$game doesn't end" }
                    ui.waitUntil(6_000) { over() || on().size == many }
                    on().firstOrNull()?.let { if (!over()) tap(it.name) }
                    ui.waitForIdle()
                }
            }
        }
    }

    @Test fun quick() {
        for ((game, set) in listOf(Game.Smash to "women", Game.Likely to "women", Game.Wheel to "cute", Game.Rated to "cars")) {
            val pics = start(set, game)
            if (game == Game.Smash) {
                // A tap shows the next photo of the same one, on the left the one before, and doesn't decide anything.
                val on = ui.onRoot()
                val many = pics[0].shots.size
                fun photo(k: Int) = wait(hasContentDescription("Photo $k of $many"))
                photo(1)
                on.performTouchInput { click(center) }
                photo(if (many > 1) 2 else 1)
                shot("smash-tapped")
                on.performTouchInput { click(Offset(width * .1f, center.y)) }
                photo(1)
                wait(hasText("1 of ${pics.size}"))
                // The first one is thrown to the right by hand.
                on.performTouchInput { down(center); repeat(6) { moveBy(Offset(width * .05f, 0f)) } }
                shot("smash")
                on.performTouchInput { repeat(3) { moveBy(Offset(width * .06f, 0f)) }; up() }
                for (n in 2..pics.size) { wait(hasText("$n of ${pics.size}")); tap("Pass") }
                ui.waitUntil(5_000) { go.over }
                assertEquals(listOf(0) + List(pics.size - 1) { 1 }, go.rounds[0].outcome.map { it[1] })
            } else {
                Thread.sleep(500)
                shot(game.id)
                finish(game, pics) { go.over }
            }
            done("${game.id}-end")
            ui.runOnUiThread { m.home() }
            ui.waitForIdle()
        }
    }

    @Test fun savesInTimeAndTooLate() {
        // Left alone, the clock of a test runs right through the three seconds.
        ui.mainClock.autoAdvance = false
        ui.waitUntil(20_000) { m.ours.isNotEmpty() }
        ui.runOnUiThread { m.play(m.ours.first { it.id == "women" }.copy(mix = listOf("save"))); go.ready = true }
        ui.mainClock.advanceTimeBy(1200)
        val pics = go.pics
        shot("save")
        all(button(pics[2].name)).onFirst().performClick()
        ui.mainClock.advanceTimeBy(300)
        shot("save-one")
        ui.mainClock.advanceTimeBy(1500)
        assertTrue(has(hasText("And now?")))
        ui.mainClock.advanceTimeBy(2200)
        assertTrue(has(hasText("Too slow", substring = true)))
        shot("save-late")
        // Whoever puts the phone down gets a result all the same.
        ui.mainClock.autoAdvance = true
        done("save-end")
        assertEquals(5, go.rounds[0].outcome.size)
        assertEquals(listOf(go.deal[2], 0), go.rounds[0].outcome[0])
    }

    @Test fun knockout() {
        val pics = start("women", Game.Knockout)
        shot("ko")
        val order = pics.map { it.name }
        ui.waitUntil(5_000) { order.count { has(button(it)) } == 2 }
        val first = pics.take(2).firstOrNull { it.more.isNotEmpty() }
        if (first != null) { all(hasContentDescription(first.name) and hasClickAction()).onFirst().performTouchInput { swipeLeft() }; ui.waitForIdle(); shot("ko-swiped"); assertEquals("a swipe isn't a pick", 1, m.stack.size - 1) }
        // Whoever stands higher in the deck always wins, so the first one does.
        repeat(7) { n ->
            assertTrue("still playing in turn $n: ${m.stack.toList().map { it::class.simpleName }}", m.stack.last() is Screen.Play)
            ui.waitUntil(5_000) { order.count { has(button(it)) } == 2 }
            val on = order.filter { has(button(it)) }
            if (on.size != 2) shot("ko-odd")
            assertEquals("a pair is on screen in turn $n: $on", 2, on.size)
            tap(on[0])
        }
        done("ko-end")
        assertTrue(has(hasText(order[0])))
        tap("Again")
        begin()
        wait(hasText("Quarter-final", substring = true))
    }

    @Test fun king() {
        val pics = start("cars", Game.King)
        for (k in 1 until pics.size) { tap(pics[0].name); if (k == 4) shot("king") }
        done("king-end")
        assertTrue(has(hasText("${pics.size - 1} in a row")))
    }

    @Test fun fmk() {
        val pics = start("men", Game.Fmk)
        for (r in 0 until 3) {
            tap(pics[r * 3].name)
            if (r == 0) shot("fmk-1")
            tap(pics[r * 3 + 1].name)
            assertTrue(has(hasText("Kill")))
            if (r == 0) {
                shot("fmk-2")
                // Taking one back frees the last one too.
                tap(pics[0].name)
                wait(hasText("Who would you fuck?"))
                tap(pics[0].name)
            }
            tap(if (r < 2) "Next three" else "Done")
        }
        done("fmk-end")
    }

    @Test fun team() {
        val pics = start("women", Game.Team)
        fun buy(k: Int, on: Boolean = false) = tap("${pics[k].name}, $${5 - k / 3}${if (on) ", on your team" else ""}")
        for (k in listOf(0, 1, 6)) buy(k)
        wait(hasText("$2"))
        buy(2)
        wait(hasText("3 on your team"))
        buy(12); buy(13)
        wait(hasText("$0"))
        shot("team")
        buy(0, on = true)
        wait(hasText("$5"))
        buy(0)
        tap("All spent. That's my team")
        done("team-end")
    }

    @Test fun last() {
        val pics = start("dogs", Game.Last)
        for (k in listOf(4, 0, 7)) tap(pics[k].name)
        Thread.sleep(700)
        shot("last")
        tap("Bring back ${pics[0].name}")
        for (k in listOf(1, 2)) tap(pics[k].name)
        done("last-end")
        assertEquals(listOf(0, 3, 5, 6, 8).map { go.deal[it] }, go.rounds[0].outcome.filter { it[1] == 1 }.map { it[0] })
    }

    @Test fun rank() {
        val pics = start("women", Game.Rank)
        for (k in 0 until 5) tap("${k + 1}")
        shot("rank")
        // From place 5 onto place 2: the ones in between move up.
        val (a, b) = listOf(5 to 4, 2 to 1).map { (p, k) -> all(hasContentDescription("In place $p: ${pics[k].name}")).fetchSemanticsNodes().first().boundsInRoot.center }
        ui.onRoot().performTouchInput { down(a); for (t in 1..10) moveTo(Offset(a.x + (b.x - a.x) * t / 10, a.y + (b.y - a.y) * t / 10)); up() }
        ui.waitForIdle()
        wait(hasContentDescription("In place 2: ${pics[4].name}"))
        for (k in 5 until 8) tap("${k + 1}")
        tap("Lock it in")
        done("rank-end")
    }

    @Test fun mini() {
        val pics = start("cars", Game.Mini)
        for (t in listOf("A", "S", "A", "A", "B", "C", "S")) tap("Put in $t")
        shot("mini")
        val from = all(hasContentDescription(pics[7].name)).fetchSemanticsNodes().first().boundsInRoot.center
        val to = all(hasContentDescription("Put in D")).fetchSemanticsNodes().first().boundsInRoot.center
        ui.onRoot().performTouchInput { down(from); for (t in 1..10) moveTo(Offset(from.x + (to.x - from.x) * t / 10, from.y + (to.y - from.y) * t / 10)) }
        shot("mini-drag")
        ui.onRoot().performTouchInput { up() }
        tap("Lock it in")
        done("mini-end")
    }

    @Test fun ownPhotosAndFriends() {
        ui.waitUntil(20_000) { m.ours.isNotEmpty() }
        val files = m.ours.flatMap { it.pics.take(3) }.mapIndexed { k, p ->
            val b = URL(BuildConfig.BASE_URL + p.src).openStream().use(BitmapFactory::decodeStream)
            File(ui.activity.cacheDir, if (k < 2) "Star ${k + 1}.png" else "${p.name}.png").also { f -> f.outputStream().use { b.compress(Bitmap.CompressFormat.PNG, 100, it) } }
        }
        val pics = together(files.map { runBlocking { m.own.add(Uri.fromFile(it)) } })
        assertEquals(listOf("Star", 2), listOf(pics[0].name, pics[0].shots.size))
        ui.runOnUiThread { m.keep(PhotoSet(MINE, "My photos", pics = pics, mix = listOf("fmk", "knockout"))) }
        wait(hasText("Yours"))
        shot("own-home")
        ui.runOnUiThread { m.open(Screen.Create) }
        wait(button("Try it"))
        shot("own")
        tap("Star")
        wait(button("Done"))
        shot("own-one")
        tap("Done")
        // Whoever makes it picks the games. They're played in the order they were tapped.
        ui.onNode(button("Mini tier list")).performScrollTo()
        shot("own-games")
        tap("Fuck, Marry, Kill"); tap("Mini tier list"); tap("Fuck, Marry, Kill")
        assertEquals(listOf("knockout", "mini", "fmk"), m.mine!!.mix)
        ui.onNode(hasSetTextAction()).performScrollTo().performTextInput("From my phone")
        all(button("Get a link")).onFirst().performScrollTo().performClick()
        ui.waitUntil(20_000) { open?.author != null && m.mine == null }
        val set = open!!
        assertEquals("From my phone", set.title)
        assertEquals(listOf(Game.Knockout, Game.Mini, Game.Fmk), set.games)
        shot("own-published")

        // A friend's result opens from its link, and playing it deals the same photos.
        val other = runBlocking { m.api.save(set.id, listOf(Round("fmk", listOf(4, 5, 6), listOf(listOf(4, 0), listOf(5, 1), listOf(6, 2))), Round("knockout", listOf(3, 1, 0, 2), listOf(listOf(3, 1), listOf(1, 2))))) }
        ui.runOnUiThread { m.link(Uri.parse("${BuildConfig.BASE_URL}/r/${other.id}")) }
        wait(button("My turn"))
        shot("friend")
        tap("My turn")
        begin()
        assertEquals(listOf(4, 5, 6), go.deal)
        tap(go.pics[0].name); tap(go.pics[1].name); tap("Done")
        begin()
        val mine = go.pics.map { it.name }
        assertEquals(listOf(3, 1, 0, 2).map { set.pics[it].name }, mine)
        for (k in listOf(0, 2)) tap(mine[k])
        ui.waitUntil(10_000) { has(button(mine[0])) && has(button(mine[2])) }
        tap(mine[0])
        wait(hasText("% the same as", substring = true))
        shot("friend-end")
        ui.runOnUiThread { m.home(); m.open(Screen.You) }
        wait(hasText("What you played"))
        shot("you")
        tap("Delete From my phone")
        tap("Delete")
        ui.waitUntil(10_000) { !has(hasContentDescription("Delete From my phone")) }
    }

    /** GIFs keep moving in the games, and are still GIFs on the website. */
    @Test fun gifs() {
        ui.waitUntil(20_000) { m.ours.isNotEmpty() }
        val files = (1..4).map { k -> File(ui.activity.cacheDir, "Dancer ${"ABCD"[k - 1]}.gif").also { it.writeBytes(gif(240, 320)) } }
        val pics = files.map { runBlocking { m.own.add(Uri.fromFile(it)) } }
        assertTrue(pics.all { it.src.endsWith(".gif") })
        ui.runOnUiThread { m.keep(PhotoSet(MINE, "GIFs", pics = pics, mix = listOf("smash"))); m.play(m.mine!!) }
        ui.waitForIdle()
        begin()
        // It moves: the same spot has both colours within a second.
        val seen = HashSet<Int>()
        ui.waitUntil(8_000) {
            ui.runOnUiThread {
                val v = ui.activity.window.decorView
                val b = Bitmap.createBitmap(v.width, v.height, Bitmap.Config.ARGB_8888)
                v.draw(Canvas(b))
                val c = b.getPixel(v.width / 2, v.height / 2)
                if (android.graphics.Color.red(c) > 200 && android.graphics.Color.blue(c) < 60) seen += 1
                if (android.graphics.Color.blue(c) > 200 && android.graphics.Color.red(c) < 60) seen += 2
            }
            seen.size == 2
        }
        shot("gif")
        val id = runBlocking { m.api.publish(m.mine!!, false) {} }
        val set = runBlocking { m.api.set(id) }
        val conn = URL(BuildConfig.BASE_URL + set.pics[0].src).openConnection()
        assertEquals("image/gif", conn.contentType)
        runBlocking { m.api.deleteSet(id) }
        ui.runOnUiThread { m.keep(null) }
    }

    /** A GIF that turns from red to blue and back. Its pixels are written out one by one, which any reader understands. */
    private fun gif(w: Int, h: Int): ByteArray {
        val out = java.io.ByteArrayOutputStream()
        fun put(vararg b: Int) = b.forEach(out::write)
        fun short(n: Int) = put(n and 255, n shr 8)
        out.write("GIF89a".toByteArray()); short(w); short(h); put(0x80, 0, 0, 255, 0, 0, 0, 0, 255)
        put(0x21, 0xFF, 11); out.write("NETSCAPE2.0".toByteArray()); put(3, 1, 0, 0, 0)
        for (color in 0..1) {
            put(0x21, 0xF9, 4, 4, 30, 0, 0, 0, 0x2C); short(0); short(0); short(w); short(h); put(0, 2)
            // Codes of three bits: 4 starts over before they'd need a fourth bit, 5 is the end.
            val bytes = java.io.ByteArrayOutputStream()
            var hold = 0
            var bits = 0
            fun code(c: Int) { hold = hold or (c shl bits); bits += 3; while (bits >= 8) { bytes.write(hold and 255); hold = hold shr 8; bits -= 8 } }
            for (k in 0 until w * h) { if (k % 2 == 0) code(4); code(color) }
            code(5)
            if (bits > 0) bytes.write(hold)
            for (part in bytes.toByteArray().asList().chunked(255)) { put(part.size); out.write(part.toByteArray()) }
            put(0)
        }
        put(0x3B)
        return out.toByteArray()
    }

    @Test fun tug() {
        ui.waitUntil(20_000) { m.ours.isNotEmpty() }
        val code = "BCDFG".toList().shuffled().joinToString("")
        ui.runOnUiThread { m.open(Screen.Tug(code, "women")) }
        wait(hasText("Waiting for someone…"))
        shot("tug-lobby")
        val friend = OkHttpClient.Builder().readTimeout(0, TimeUnit.SECONDS).build().newWebSocket(Request.Builder().url("${BuildConfig.BASE_URL}/tug/$code?set=men").build(), object : WebSocketListener() {
            override fun onOpen(webSocket: WebSocket, response: Response) {}
        })
        tap("Start, 1 on 1")
        var shots = 0
        val until = System.currentTimeMillis() + 60_000
        while (!has(button("Rematch"))) {
            check(System.currentTimeMillis() < until) { "Nobody won" }
            if (has(hasText("TAP TAP TAP"))) {
                repeat(3) { all(hasContentDescription("Pull")).onFirst().performTouchInput { down(center); up() } }
                if (++shots == 5) shot("tug")
                // Taps come at the speed of fingers, or the website won't count them.
                Thread.sleep(60)
            } else Thread.sleep(60)
        }
        assertTrue(has(hasText("You won 2–0")))
        shot("tug-end")
        friend.close(1000, null)
    }
}
