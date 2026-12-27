package com.tierdrop.app

import com.tierdrop.app.engine.Question
import com.tierdrop.app.engine.Rng
import com.tierdrop.app.engine.Round
import com.tierdrop.app.engine.fit
import com.tierdrop.app.engine.next
import com.tierdrop.app.engine.rank
import java.io.File
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

@Serializable
private data class Case(
    val n: Int, val games: List<String>, val seed: Int, val rounds: List<Round>,
    val questions: List<Question>, val mean: List<Double>, val order: List<Int>,
)

class EngineTest {
    private val cases = Json { ignoreUnknownKeys = true }
        .decodeFromString<List<Case>>(File("../../shared/engine-fixtures.json").readText())

    @Test
    fun asksExactlyWhatTheWebsiteAsks() {
        for (c in cases) {
            val rand = Rng(c.seed)
            c.questions.forEachIndexed { k, q ->
                assertEquals("n=${c.n} games=${c.games} card $k", q, next(c.n, c.games, c.rounds.take(k), rand))
            }
            assertNull(next(c.n, c.games, c.rounds, rand))
        }
    }

    @Test
    fun ranksExactlyLikeTheWebsite() {
        for (c in cases) {
            assertArrayEquals(c.mean.toDoubleArray(), fit(c.n, c.rounds).mean, 1e-8)
            assertEquals(c.order, rank(c.n, c.rounds))
        }
    }
}
