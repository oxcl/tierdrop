package com.tierdrop.app

import org.junit.Assert.assertEquals
import org.junit.Test

class GamesTest {
    private fun o(vararg p: Pair<Int, Int>) = p.map { listOf(it.first, it.second) }

    @Test fun comparesTwoPeopleLikeTheWebsite() {
        assertEquals(0, alike(Game.Rank, o(0 to 1, 1 to 2, 2 to 3), o(2 to 1, 1 to 2, 0 to 3)))
        assertEquals(100, alike(Game.Rank, o(0 to 1, 1 to 2, 2 to 3), o(0 to 1, 1 to 2, 2 to 3)))
        assertEquals(33, alike(Game.Fmk, o(0 to 0, 1 to 1, 2 to 2), o(0 to 0, 2 to 1, 1 to 2)))
        assertEquals(50, alike(Game.Team, o(0 to 5, 1 to 5), o(0 to 5, 3 to 1)))
        assertEquals(0, alike(Game.Knockout, o(0 to 1, 1 to 2), o(1 to 1, 0 to 2)))
    }

    @Test fun readsNamesFromFiles() {
        assertEquals("Pedro Pascal", nameFrom("pedro-pascal_1200x800.jpg"))
        assertEquals("Jennie 2", nameFrom("Jennie 2.webp"))
        for (dull in listOf("IMG_4032.jpg", "1000012345.jpg", "Screenshot_2026.png", "a94f5374fce5.jpg")) assertEquals(dull, "", nameFrom(dull))
    }

    @Test fun putsPhotosOfTheSameOneTogether() {
        val all = together(listOf("Jennie 2", "Mo", "iPhone 15", "Jennie 1", "iPhone 16", "", "", "Bo", "Bo").mapIndexed { k, n -> Pic(n, "$k") })
        assertEquals(listOf("Jennie", "Mo", "iPhone 15", "iPhone 16", "", "", "Bo"), all.map { it.name })
        assertEquals(listOf("3", "0"), all[0].shots.map { it.src })
        assertEquals(2, all.last().shots.size)
    }
}
