package com.tierdrop.app

import androidx.compose.ui.semantics.SemanticsProperties
import android.content.Context
import android.net.Uri
import android.graphics.Paint
import android.graphics.Color
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.hasClickAction
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.isEnabled
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onFirst
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performTextInput
import androidx.compose.ui.test.performTouchInput
import androidx.compose.ui.test.swipe
import com.tierdrop.app.ui.GAME_INFO
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.test.hasTestTag
import androidx.compose.ui.test.onNodeWithTag
import androidx.core.content.edit
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModelProvider
import androidx.test.platform.app.InstrumentationRegistry
import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.BeforeClass
import org.junit.Rule
import org.junit.Test

/** Uses the real app against a running website (see tierdrop.debugBaseUrl). Leaves screenshots in files/shots. */
class PlayThroughTest {
    @get:Rule val ui = createAndroidComposeRule<MainActivity>()

    companion object {
        /** These tests start on the home page. WelcomeTest covers the introduction. */
        @BeforeClass @JvmStatic
        fun skipTheIntroduction() = InstrumentationRegistry.getInstrumentation().targetContext.getSharedPreferences("settings", Context.MODE_PRIVATE).edit(commit = true) { putBoolean("welcomed", true) }
    }

    private val button = hasClickAction() and isEnabled()
    private fun all(m: SemanticsMatcher) = ui.onAllNodes(m)
    private fun has(m: SemanticsMatcher) = all(m).fetchSemanticsNodes().isNotEmpty()
    private fun wait(m: SemanticsMatcher) = ui.waitUntil(15_000) { has(m) }
    private fun tap(m: SemanticsMatcher) = all(m).onFirst().performClick()

    private fun shot(name: String) = ui.runOnIdle {
        val v = ui.activity.window.decorView
        val b = Bitmap.createBitmap(v.width, v.height, Bitmap.Config.ARGB_8888)
        v.draw(Canvas(b))
        File(File(ui.activity.filesDir, "shots").apply { mkdirs() }, "$name.png").outputStream().use { b.compress(Bitmap.CompressFormat.PNG, 90, it) }
    }

    private fun makeList(title: String, vararg games: String) {
        wait(hasText("Make a list") and hasClickAction())
        tap(hasText("Make a list") and hasClickAction())
        wait(hasContentDescription("Best pizza toppings"))
        ui.onNode(hasContentDescription("Best pizza toppings") and hasSetTextAction()).performTextInput(title)
        val add = ui.onNode(hasContentDescription("Pineapple") and hasSetTextAction())
        add.performTextInput("🍕 Pizza\n🌮 Tacos\n3. 🍣 Sushi\n- Ramen\npizza\n🇮🇹 Lasagne al forno della nonna\nFalafel")
        assertTrue("a pasted list is split, cleaned and deduplicated", has(hasText("6 of 40")))
        assertTrue(has(hasText("Lasagne al forno della nonna")))
        val draft = ViewModelProvider(ui.activity)[AppModel::class.java].draft
        ui.waitUntil(10_000) { draft.items.first { it.name == "Falafel" }.emoji == "🧆" }
        shot("create")
        for ((id, info) in GAME_INFO) if (info.blurb.isNotEmpty() && id !in games) all(hasText(info.name)).onFirst().performScrollTo().performClick()
        ui.onNode(hasText("Publish list")).performScrollTo().performClick()
        wait(hasText("It's live! Play it first, then send it around."))
        shot("list")
    }

    private val seen = HashSet<String>()
    private var rotate = false

    private fun play() {
        tap(hasText("Play") and button)
        for (turn in 0 until 40) {
            ui.waitUntil(15_000) { game()?.let { !it.locked && it.question != null } ?: has(hasText("See my tier list")) }
            val id = game()?.question?.g ?: return
            if (id == "blitz") {
                // The test clock would burn the three seconds before we get to tap, so step through it by hand.
                ui.mainClock.autoAdvance = false
                ui.mainClock.advanceTimeBy(600)
                if (has(hasTestTag("intro"))) { tap(hasTestTag("intro")); ui.mainClock.advanceTimeBy(100) }
                cards(0)
                ui.mainClock.autoAdvance = true
                assertTrue("the tap beat the clock", game()!!.rounds.last().a[0] == 0)
                // Not on the first one: its intro would replay and hold the timer back.
                if (rotate && id in seen) {
                    // The answered card is rebuilt with a fresh three seconds. It must not answer the next one.
                    val n = game()!!.rounds.size
                    ui.mainClock.autoAdvance = false
                    ui.activityRule.scenario.recreate()
                    ui.mainClock.advanceTimeBy(1_500)
                    ui.waitUntil(5_000) { game()?.locked == false }
                    ui.mainClock.advanceTimeBy(1_800)
                    assertEquals("only real answers count", n, game()!!.rounds.size)
                    ui.mainClock.autoAdvance = true
                    rotate = false
                    continue
                }
                if (seen.add(id)) { Thread.sleep(500); shot("game-blitz-done") }
                continue
            }
            ui.waitForIdle()
            if (has(hasTestTag("intro"))) { if (seen.add("intro")) shot("intro"); tap(hasTestTag("intro")) }
            ui.waitForIdle()
            if (seen.add(id)) shot("game-$id")
            when (id) {
                "tug" -> {
                    all(hasContentDescription(" or ", substring = true)).onFirst().performTouchInput { swipe(center, centerRight, 200) }
                    if (seen.add("tug2")) shot("game-tug-pulled")
                    assertTrue(has(hasText("No contest!", substring = true)))
                    tap(hasText("Lock it in"))
                }
                // Once by dragging the sticker onto a rung, after that by tapping.
                "slot" -> if (seen.add("drag")) {
                    val to = all(hasContentDescription("Between ", substring = true)).onFirst().fetchSemanticsNode().boundsInRoot.center
                    ui.onNodeWithTag("subject").performTouchInput { down(center); moveBy(Offset(30f, 30f)) }
                    ui.onNodeWithTag("stage").performTouchInput { moveTo(to); advanceEventTime(50); moveBy(Offset(1f, 1f)) }
                    shot("game-slot-drag")
                    ui.onNodeWithTag("stage").performTouchInput { up() }
                    ui.waitUntil(3_000) { game()?.locked == true }
                    assertEquals("dropped where it was dragged", 1, game()!!.rounds.last().a[0])
                } else tap(hasContentDescription("Between ", substring = true) and button)
                "tier" -> tap(hasText("Great") and button)
                "blind" -> for (k in 1..5) { tap(hasContentDescription("Put it at number $k")); if (k == 2 && seen.add("blind2")) shot("game-blind-mid") }
                "best" -> { cards(0); if (seen.add("best2")) shot("game-best-mid"); cards(2) }
                "king" -> { cards(1); cards(0); cards(1); if (seen.add("king2")) shot("game-king-done") }
                else -> { cards(0); if (seen.add("$id-done")) { Thread.sleep(500); shot("game-$id-done") } }
            }
        }
        error("the game never ended")
    }

    private fun game() = (ViewModelProvider(ui.activity)[AppModel::class.java].stack.last() as? Screen.Play)?.game
    private fun cards(n: Int) { all(hasTestTag("pick$n") and button).onFirst().performClick() }

    @Test
    fun makeAListPlayItAndSeeTheResult() {
        wait(hasText("Play today's list"))
        Thread.sleep(1500)
        shot("home")
        makeList("Friday dinner", *GAME_INFO.keys.toTypedArray())
        play()
        wait(hasText("See my tier list") and button)
        shot("reveal")
        tap(hasText("See my tier list"))
        wait(hasText("Share this card"))
        shot("result")
        ui.onNode(hasContentDescription("Your name") and hasSetTextAction()).performScrollTo()
        shot("result-bottom")
        ui.onNode(hasText("Copy link")).performScrollTo()
        Thread.sleep(3000)
        shot("share")
        assertEquals("results belong to whoever played", 1, all(hasText("Start an argument")).fetchSemanticsNodes().size)
        val card = File(ui.activity.cacheDir, "shared/tierdrop.png").apply { delete() }
        ui.onNode(hasText("Share this card")).performScrollTo().performClick()
        ui.waitUntil(20_000) { card.length() > 10_000 }
    }

    @Test fun playsTug() = only("tug")
    @Test fun playsSlot() = only("slot")
    @Test fun playsTier() = only("tier")
    @Test fun playsKing() = only("king")
    @Test fun playsBlitz() = only("blitz")
    @Test fun survivesRotationRightAfterAnAnswer() { rotate = true; only("blitz") }
    @Test fun playsBlind() = only("blind")
    @Test fun playsBest() = only("best")
    @Test fun playsDuel() = only("duel")

    private fun only(game: String) {
        makeList("Only $game", game)
        play()
        assertTrue(game in seen)
        assertTrue("every game ends with the final", "final" in seen)
    }

    // --- playing together ---

    private fun party() = (ViewModelProvider(ui.activity)[AppModel::class.java]).let { m -> (m.stack.last() as? Screen.Party)?.let { m.room(it.code).party } }
    private fun name(who: String) {
        wait(hasContentDescription("Your name") and hasSetTextAction())
        ui.onNode(hasContentDescription("Your name") and hasSetTextAction()).performTextInput(who)
    }

    /** Answers every card until the ranking is in. Returns how many went through. */
    private fun playTogether(turn: Boolean = false): Int {
        var n = -1
        var mine = 0
        var turned = !turn
        while (true) {
            ui.waitUntil(45_000) { party()?.let { it.phase == "end" || (it.phase == "play" && it.n != n) } == true }
            val p = party()!!
            if (p.phase == "end") return mine
            n = p.n
            val id = p.question!!.g
            ui.waitForIdle()
            if (has(hasTestTag("intro"))) { shot("party-intro"); tap(hasTestTag("intro")); ui.waitForIdle() }
            if (seen.add("party-$id")) shot("party-$id")
            if (id != "blitz") runCatching {
                when (id) {
                    "tug" -> { all(hasContentDescription(" or ", substring = true)).onFirst().performTouchInput { swipe(center, centerRight, 200) }; tap(hasText("Lock it in")) }
                    "slot" -> tap(hasContentDescription("Between ", substring = true) and button)
                    "tier" -> tap(hasText("Great") and button)
                    "blind" -> for (k in 1..5) tap(hasContentDescription("Put it at number $k"))
                    "best" -> { cards(0); cards(2) }
                    "king" -> for (k in listOf(1, 0, 1)) cards(k)
                    else -> cards(0)
                }
            }.onFailure { if (party()?.n == n && party()?.phase == "play") throw it }
            if (seen.add("party-wait")) { ui.waitForIdle(); shot("party-wait") }
            if (!turned) { turned = true; ui.activityRule.scenario.recreate(); ui.waitForIdle(); assertEquals("still the same party after turning the phone", p.code, party()?.code) }
            ui.waitUntil(45_000) { party()?.let { it.phase != "play" || it.n != n } == true }
            val v = party()!!
            if (v.phase == "show" && v.n == n) {
                if (v.verdict!!.picks.any { v.you in it.who }) mine++
                ui.waitForIdle()
                if (seen.add("verdict-${v.verdict.picks.size}")) { Thread.sleep(900); ui.waitForIdle(); shot("party-verdict-${v.verdict.picks.size}") }
            }
        }
    }

    private fun ending() {
        wait(hasText("See how you all did") and button)
        shot("party-reveal")
        tap(hasText("See how you all did"))
        wait(hasText("Share this card"))
        shot("party-end")
        ui.onNode(hasText("Copy link")).performScrollTo()
        Thread.sleep(3000)
        shot("party-share")
        val card = File(ui.activity.cacheDir, "shared/tierdrop.png").apply { delete() }
        ui.onNode(hasText("Share this card")).performScrollTo().performClick()
        ui.waitUntil(20_000) { card.length() > 10_000 }
        ui.onNode(hasText("See my own tier list")).performScrollTo()
        shot("party-end-more")
    }

    @Test
    fun makesAListFromPicturesAndLogos() {
        wait(hasText("Make a list") and hasClickAction())
        tap(hasText("Make a list") and hasClickAction())
        wait(hasContentDescription("Best pizza toppings"))
        ui.onNode(hasContentDescription("Best pizza toppings") and hasSetTextAction()).performTextInput("Logos and pictures")
        ui.onNode(hasContentDescription("Pineapple") and hasSetTextAction()).performTextInput("Chrome\nFirefox\nSafari\nOpera\n")
        val m = ViewModelProvider(ui.activity)[AppModel::class.java]
        val items = m.draft.items
        ui.waitUntil(10_000) { items.first().image == "logo-chrome" }
        // The system's picker belongs to another app, so this hands over what it would have returned.
        val files = listOf("red-ball_600x600.png" to Color.RED, "IMG_4032.png" to Color.BLUE, "IMG_4033.png" to Color.GREEN).map { (name, colour) ->
            val b = Bitmap.createBitmap(1400, 900, Bitmap.Config.ARGB_8888)
            Canvas(b).drawCircle(700f, 450f, 380f, Paint(Paint.ANTI_ALIAS_FLAG).apply { color = colour })
            Uri.fromFile(File(ui.activity.cacheDir, name).apply { outputStream().use { b.compress(Bitmap.CompressFormat.PNG, 100, it) } })
        }
        ui.runOnIdle { m.drop(files) }
        ui.waitUntil(20_000) { items.size == 7 && items.none { it.busy } }
        assertEquals(null, m.draft.error)
        assertEquals("Red Ball", items[4].name)
        assertTrue(items.drop(4).all { it.image != null })
        // See-through pictures are cut out along their shape, anything else becomes a print.
        val sticker = StickerMaker.make(ui.activity, files[0])
        val made = BitmapFactory.decodeByteArray(sticker, 0, sticker.size)
        assertEquals(480 to 480, made.width to made.height)
        assertEquals(listOf(0, 255), listOf(made.getPixel(70, 70), made.getPixel(240, 235)).map(Color::alpha))
        assertTrue(has(hasText("Name every picture")))
        shot("pictures")
        ui.onAllNodes(hasContentDescription("Change this picture")).onFirst().performScrollTo().performClick()
        wait(hasText("Done") or hasText("Next"))
        ui.onNode(hasContentDescription("Name it") and hasSetTextAction()).performTextInput("Blue Ball")
        tap(hasText("Next") and hasClickAction())
        ui.waitUntil(5_000) { items[5].name == "Blue Ball" }
        ui.onNode(hasContentDescription("Name it") and hasSetTextAction()).performTextInput("Green Ball")
        tap(hasText("Done") and hasClickAction())
        ui.waitUntil(5_000) { items[6].name == "Green Ball" }
        shot("pictures2")
        ui.onNode(hasText("Publish list")).performScrollTo().performClick()
        wait(hasText("It's live! Play it first, then send it around."))
        shot("pictures3")
    }

    @Test
    fun hostsAPartyAndStartsAnother() {
        wait(hasText("Start a party"))
        ui.onNode(hasText("Start a party")).performScrollTo()
        Thread.sleep(800)
        shot("party-home")
        tap(hasText("Start a party"))
        name("Ana")
        shot("party-name")
        tap(hasText("Open the party") and button)
        wait(hasText("Waiting for someone to join…"))
        val code = party()!!.code
        val bo = Friend("Bo")
        val charlotte = Friend("Charlotte")
        try {
            bo.join(code)
            charlotte.join(code)
            wait(hasText("Start with 3 players") and button)
            Thread.sleep(800)
            shot("party-lobby")
            bo.play(code, 500)
            charlotte.play(code, 1500)
            tap(hasText("Start with 3 players"))
            val mine = playTogether(turn = true)
            val cards = party()!!.n + 1
            assertTrue("the phone's answers count ($mine of $cards)", mine >= cards - 2)
            assertEquals(3, party()!!.result!!.players.size)
            ending()
            ui.onNode(hasText("Next list, same people")).performScrollTo().performClick()
            wait(hasContentDescription("Search lists"))
            Thread.sleep(1500)
            ui.onNode(hasText("Never mind")).performScrollTo()
            shot("party-next")
            ui.onNode(hasText("Play this one again")).performScrollTo().performClick()
            ui.waitUntil(15_000) { party()?.phase in listOf("lobby", "play") }
            assertEquals("everyone is still in", 3, party()!!.players.size)
            listOf(bo, charlotte).forEach { f -> f.trouble?.let { throw it } }
        } finally { bo.stop(); charlotte.stop() }
    }

    /** Pass -e room CODE to join a party that somebody opened elsewhere, for example in a browser. */
    @Test
    fun joinsAPartyByCode() {
        val given = InstrumentationRegistry.getArguments().getString("room")
        val bo = if (given == null) Friend("Bo") else null
        val code = given ?: bo!!.open()
        try {
            wait(hasContentDescription("CODE"))
            ui.onNode(hasContentDescription("CODE")).performScrollTo().performTextInput(code.lowercase())
            tap(hasText("Join") and button)
            wait(hasText("Join in"))
            name("Dee")
            shot("party-join")
            tap(hasText("Join in") and button)
            wait(hasText("Waiting for ", substring = true))
            shot("party-guest")
            if (bo != null) { bo.play(code, 600); bo.host(code, "start") }
            ui.waitUntil(30_000) { party()?.phase == "play" }
            val mine = playTogether()
            val cards = party()!!.n + 1
            assertTrue("the phone's answers count ($mine of $cards)", mine >= cards - 2)
            ending()
            wait(hasText("can start another round.", substring = true))
            bo?.trouble?.let { throw it }
        } finally { bo?.stop() }
    }

    @Test
    fun saysSoWhenThereIsNoSuchParty() {
        wait(hasContentDescription("CODE"))
        ui.onNode(hasContentDescription("CODE")).performScrollTo().performTextInput("zzzz")
        tap(hasText("Join") and button)
        wait(hasText("No party here"))
        shot("party-none")
    }

    @Test
    fun findsItsWayBackToThePartyAfterAndroidClosedTheApp() {
        ui.runOnUiThread {
            assertEquals(Screen.Party("BCDF"), AppModel(ui.activity.application, SavedStateHandle(mapOf("party" to "BCDF"))).stack.last())
        }
    }
}
