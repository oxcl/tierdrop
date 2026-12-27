package com.tierdrop.app

import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Test

class RoomTest {
    private fun party(round: Int, phase: String, n: Int) =
        Party("BCDF", round, phase, n, 5000, 14_000, "a", "a", Result.Of("l", "Snacks", emptyList(), 0, "", ""), emptyList(), null, null, null, null)

    @Test fun aNewRoundStartsCleanEvenIfTheLobbyWasMissed() = runBlocking {
        val r = Room("BCDF")
        r.show(r.turn()) { party(1, "play", 10) }
        r.mine = 10
        r.show(r.turn()) { party(1, "end", 10) }
        assertEquals("still the same round", 10, r.mine)
        r.show(r.turn()) { party(2, "play", 10) }
        assertEquals("the last round's answer doesn't count here", -1, r.mine)
    }

    @Test fun aSlowReplyNeverReplacesANewerOne() = runBlocking {
        val r = Room("BCDF")
        val slow = r.turn()
        r.show(r.turn()) { party(1, "show", 3) }
        r.show(slow) { party(1, "play", 3) }
        assertEquals("show", r.party!!.phase)
    }
}
