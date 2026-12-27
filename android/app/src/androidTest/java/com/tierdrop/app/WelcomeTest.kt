package com.tierdrop.app

import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Canvas
import android.net.Uri
import androidx.compose.ui.test.hasClickAction
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.hasTestTag
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.isEnabled
import androidx.compose.ui.test.junit4.v2.createEmptyComposeRule
import androidx.compose.ui.test.onFirst
import androidx.compose.ui.test.performClick
import androidx.core.content.edit
import androidx.lifecycle.ViewModelProvider
import androidx.test.core.app.ActivityScenario
import androidx.test.platform.app.InstrumentationRegistry
import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test

/** The introduction. Needs no website. */
class WelcomeTest {
    @get:Rule val ui = createEmptyComposeRule()
    private val app: Context = InstrumentationRegistry.getInstrumentation().targetContext
    private lateinit var scenario: ActivityScenario<MainActivity>

    @Before fun forget() = app.getSharedPreferences("settings", Context.MODE_PRIVATE).edit(commit = true) { clear() }

    private fun start(link: String? = null) { scenario = ActivityScenario.launch(Intent(app, MainActivity::class.java).apply { link?.let { data = Uri.parse(it) } }) }
    private fun stack(): List<Screen> { var s = emptyList<Screen>(); scenario.onActivity { s = ViewModelProvider(it)[AppModel::class.java].stack.toList() }; return s }
    private fun wait(text: String) = ui.waitUntil(10_000) { ui.onAllNodes(hasText(text)).fetchSemanticsNodes().isNotEmpty() }
    private fun tap(text: String) = ui.onNode(hasText(text) and hasClickAction()).performClick()
    private fun pick(n: Int) = ui.onAllNodes(hasTestTag("pick$n") and isEnabled()).onFirst().performClick()
    private fun shot(name: String) {
        Thread.sleep(700)
        ui.waitForIdle()
        scenario.onActivity {
            val v = it.window.decorView
            val b = Bitmap.createBitmap(v.width, v.height, Bitmap.Config.ARGB_8888)
            v.draw(Canvas(b))
            File(File(it.filesDir, "shots").apply { mkdirs() }, "$name.png").outputStream().use { f -> b.compress(Bitmap.CompressFormat.PNG, 90, f) }
        }
    }

    @Test
    fun ranksFourThingsAndNeverComesBack() {
        start()
        wait("Hi, I'm Drip!")
        shot("welcome-1")
        tap("Show me")
        wait("Tap the one you love")
        shot("welcome-2")
        pick(1) // loves sushi
        wait("Now lose one")
        pick(0) // drops pizza
        wait("Which one wins?")
        shot("welcome-3")
        pick(1) // tacos beat the burger
        wait("You made a tier list!")
        shot("welcome-4")
        val height = { food: String -> ui.onNode(hasText(food)).fetchSemanticsNode().boundsInRoot.top }
        assertEquals(listOf("Sushi", "Tacos", "Burger", "Pizza"), listOf("Pizza", "Sushi", "Burger", "Tacos").sortedBy(height))
        scenario.recreate()
        wait("You made a tier list!")
        assertEquals("the ranking survives turning the phone", listOf("Sushi", "Tacos", "Burger", "Pizza"), listOf("Pizza", "Sushi", "Burger", "Tacos").sortedBy(height))
        tap("What else is there?")
        wait("Let's play")
        shot("welcome-5")
        tap("Let's play")
        ui.waitForIdle()
        assertEquals(listOf(Screen.Home), stack())
        scenario.close()
        start()
        assertEquals("only shown once", listOf(Screen.Home), stack())
    }

    @Test
    fun canBeSkippedAndGoesBackAStep() {
        start()
        wait("Show me")
        tap("Show me")
        wait("Tap the one you love")
        pick(2)
        wait("Now lose one")
        scenario.onActivity { it.onBackPressedDispatcher.onBackPressed() }
        wait("Hi, I'm Drip!")
        tap("Show me")
        wait("Tap the one you love")
        assertTrue(ui.onAllNodes(hasContentDescription("Step 2 of 5")).fetchSemanticsNodes().isNotEmpty())
        tap("Skip")
        ui.waitForIdle()
        assertEquals(listOf(Screen.Home), stack())
    }

    @Test
    fun staysOutOfTheWayOfASharedLink() {
        start("https://example.com/l/abc")
        assertEquals(listOf(Screen.Home, Screen.List("abc")), stack())
        scenario.close()
        forget()
        start("https://example.com/")
        assertEquals("the front page isn't a list", listOf(Screen.Welcome), stack())
    }
}
