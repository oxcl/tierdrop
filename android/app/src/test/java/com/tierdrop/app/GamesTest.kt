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

    @Test fun dealsNewFacesAndThenTheFavourites() {
        val first = nextDeal(Game.Fmk, 20, emptyList(), 3)
        val one = Round("fmk", first, first.mapIndexed { at, k -> listOf(k, at % 3) })
        val second = nextDeal(Game.Mini, 20, listOf(one), 3)
        assertEquals(emptySet<Int>(), first.toSet() intersect second.toSet())
        val two = Round("mini", second, second.mapIndexed { at, k -> listOf(k, if (at < 4) 0 else 4) })
        val last = nextDeal(Game.Knockout, 20, listOf(one, two), 3)
        assertEquals(listOf(3, 5, 4), listOf(first.size, second.size, last.size))
        assertEquals(true, last.all { it == first[1] || it in second.take(4) })
        assertEquals(false, last.any { it in first.filterIndexed { at, _ -> at % 3 == 2 } })
        assertEquals(100, together(listOf(one, two), listOf(one, two)))
        assertEquals(second[0], best(listOf(two)))
    }

    @Test fun playsWhatTheMakerChose() {
        fun set(n: Int, vararg mix: String) = PhotoSet("x", "X", pics = List(n) { Pic("$it", "$it") }, mix = mix.toList())
        assertEquals(listOf(Game.King, Game.Mini), set(6, "king", "team", "from the future", "mini", "king").games)
        assertEquals(listOf(Game.Fmk, Game.Knockout), set(4).games)
        val go = Go(set(8, "last", "king"))
        assertEquals(Game.Last, go.game)
        go.ended(listOf(go.pics[0] to 1), go.pics)
        assertEquals("not before it has started", 0, go.rounds.size)
        go.ready = true
        go.ended(listOf(go.pics[0] to 1), go.pics)
        assertEquals(listOf(Game.King, false, false), listOf(go.game, go.ready, go.over))
        for (n in listOf(4, 5, 9, 10, 64)) assertEquals(true, surprise(n).let { it.last().crowns && it.all { g -> g.min <= n } && it.size > 1 })
    }

    @Test fun quickGames() {
        // The website works out the same number for these, in web/test/api.test.ts.
        assertEquals(3, askFrom(listOf("/b.webp", "/a.webp", "/c.webp", "/d.webp").map { Pic("", it) }))
        for (g in Game.entries) for (n in g.min..64) assertEquals("$g $n", true, sizeOf(g, n, false).let { it in 3..12 && it <= n })
        val swiped = Round("smash", listOf(0, 1, 2, 3), o(2 to 0, 0 to 1, 1 to 0, 3 to 0))
        assertEquals(1, best(listOf(swiped, Round("last", listOf(0, 1, 2, 3), o(0 to 1, 1 to 1, 2 to 2, 3 to 2)))))
        assertEquals("Stays", Game.Last.mark(1, 0).first)
    }
}
