package com.tierdrop.app

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import kotlin.math.floor
import kotlin.math.log2
import kotlin.math.min
import kotlin.math.roundToInt
import kotlinx.serialization.Serializable

/** One game of a mix: who was dealt, and how it ended. The same as on the website, in web/lib/mix.ts. */
@Serializable
data class Round(
    val game: String, val deal: List<Int>, val outcome: List<List<Int>>,
    /** Per part of the outcome: how many percent of people had it the same way. */
    val crowd: List<Int?> = emptyList(),
) {
    val kind get() = Game.of(game)
}

/** A finished mix that's on the website. The deals are in it, so a friend can play the very same rounds. */
@Serializable
data class Shared(val id: String, val name: String, val userId: String, val set: PhotoSet, val rounds: List<Round>, val best: Int, val share: Int? = null)

const val MOST_ROUNDS = 6

/** How many a game gets. Rounds are short, so a mix doesn't drag on. A game that's all there is gets more. */
fun sizeOf(game: Game, n: Int, alone: Boolean): Int {
    val most = min(n, if (alone) game.alone else game.round)
    return when (game) {
        Game.Knockout -> 1 shl floor(log2(most.toFloat())).toInt()
        Game.Fmk -> most - most % 3
        Game.Team -> most - most % 5
        else -> most
    }
}

/** Games that work with this many photos, in a random order that ends with a winner. */
fun surprise(n: Int): List<Game> {
    val can = Game.entries.filter { it.min <= n }.shuffled()
    val last = can.first { it.crowns }
    return (can - last).take(3) + last
}

/** How much someone was liked, from 0 to 1, over all the rounds they were in. */
private fun liking(rounds: List<Round>): Map<Int, Double> {
    val all = HashMap<Int, MutableList<Double>>()
    for (r in rounds) {
        val how = r.outcome.associate { it[0] to it[1] }
        for (k in r.deal) {
            val v = how[k]
            all.getOrPut(k, ::mutableListOf) += if (v == null) .25 else when (r.kind?.means) {
                Means.Place -> 1 - (v - 1.0) / r.deal.size
                Means.Streak -> if (r.outcome[0][0] == k) 1.0 else min(.9, .4 + v.toDouble() / r.deal.size)
                Means.Fate -> listOf(.9, 1.0, .0)[v]
                Means.Tier -> 1 - v / 4.0
                Means.Price, null -> .8
            }
        }
    }
    return all.mapValues { it.value.average() }
}

/** Who plays the next round. New faces first, but the last round is between the favourites so far. */
fun nextDeal(game: Game, n: Int, before: List<Round>, mix: Int): List<Int> {
    val liked = liking(before)
    val last = before.size == mix - 1
    return (0 until n).shuffled().sortedByDescending { liked[it] ?: if (last) .5 else 2.0 }.take(sizeOf(game, n, mix == 1)).shuffled()
}

/** Who came out on top: the winner of the last round. If that round has none, whoever was liked best overall. */
fun best(rounds: List<Round>): Int {
    val last = rounds.last()
    if (last.kind?.crowns == true) return last.outcome[0][0]
    val liked = liking(rounds)
    return last.outcome.map { it[0] }.maxBy { liked.getValue(it) }
}

/** How alike two people were over the same rounds, 0 to 100. */
fun together(a: List<Round>, b: List<Round>): Int =
    a.zip(b).map { (x, y) -> val g = x.kind; if (g != null && x.game == y.game) alike(g, x.outcome, y.outcome) else 0 }.average().roundToInt()

/** How somebody's mix compares with a friend's, in one line. */
fun versus(set: PhotoSet, rounds: List<Round>, vs: Shared): String {
    val same = together(rounds, vs.rounds)
    val guest = vs.name == "Guest"
    val end = when {
        same == 100 -> ". Scary."
        best(rounds) == vs.best -> ". Same winner!"
        else -> " · ${if (guest) "Your friend" else vs.name} picked ${set.pics[vs.best].name.ifEmpty { "someone else" }}"
    }
    return "$same% the same as ${if (guest) "your friend" else vs.name}$end"
}

/** One go at a set, from the first round to the last. [vs] is somebody else's go at it, and then the rounds are dealt the same. */
class Go(val set: PhotoSet, val vs: Shared? = null) {
    val id = next++
    val games = vs?.rounds?.mapNotNull { it.kind } ?: set.games
    var rounds by mutableStateOf(emptyList<Round>())
        private set
    var deal by mutableStateOf(draw())
        private set
    /** The title of the round has been shown. */
    var ready by mutableStateOf(false)

    val over get() = rounds.size == games.size
    val game get() = games[min(rounds.size, games.lastIndex)]
    val pics get() = deal.map { set.pics[it] }

    private fun draw() = vs?.rounds?.get(rounds.size)?.deal ?: nextDeal(game, set.pics.size, rounds, games.size)

    fun ended(rows: List<Pair<Pic, Int>>, dealt: List<Pic>) {
        if (over || !ready) return
        val at = set.pics.withIndex().associate { (k, p) -> p.src to k }
        rounds = rounds + Round(game.id, dealt.map { at.getValue(it.src) }, rows.map { (p, v) -> listOf(at.getValue(p.src), v) })
        if (!over) { ready = false; deal = draw() }
    }

    private companion object { var next = 0 }
}
