package com.tierdrop.app.engine

import kotlin.math.abs
import kotlin.math.exp
import kotlin.math.floor
import kotlin.math.ln
import kotlin.math.log2
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlinx.serialization.Serializable

/**
 * Port of web/lib/engine.ts, which has the full explanation. Both must reproduce
 * shared/engine-fixtures.json, so change them together.
 */

/** In the same order as GAMES on the web: the order affects which game gets picked. */
val GAMES = listOf("duel", "tug", "best", "slot", "tier", "king", "blitz", "blind")
const val FINAL = "final"

@Serializable
data class Question(val g: String, val i: List<Int>)

@Serializable
data class Round(val g: String, val i: List<Int>, val a: List<Int>)

val TIERS = listOf("S", "A", "B", "C", "D")
const val MIN_ITEMS = 4
const val MAX_ITEMS = 40
const val BLITZ_MS = 3000

private const val PRIOR_VAR = 2.25
private val TIER_CENTRE = doubleArrayOf(2.0, 1.0, 0.0, -1.0, -2.0)
private const val TIER_WEIGHT = 0.8

private class Pair2(val x: Int, val y: Int, val p: Double, val w: Double)
private class Pull(val x: Int, val t: Double, val w: Double)
private class Evidence(val pairs: List<Pair2>, val pulls: List<Pull>)

private fun evidence(rounds: List<Round>): Evidence {
    val pairs = ArrayList<Pair2>()
    val pulls = ArrayList<Pull>()
    fun beat(x: Int, y: Int, w: Double, p: Double = 1.0) = pairs.add(Pair2(x, y, p, w))
    for ((g, i, a) in rounds) when (g) {
        "duel" -> beat(i[a[0]], i[1 - a[0]], 1.0)
        FINAL -> beat(i[a[0]], i[1 - a[0]], 1.5)
        "tug" -> beat(i[0], i[1], 1.3, 0.5 - (0.47 * a[0]) / 100)
        "best" -> {
            val (b, w) = a
            for (k in i.indices) if (k != b) beat(i[b], i[k], if (k == w) 1.0 else 0.8)
            for (k in i.indices) if (k != b && k != w) beat(i[k], i[w], 0.8)
        }
        "slot" -> for (k in 1 until i.size) if (a[0] < k) beat(i[0], i[k], 0.9) else beat(i[k], i[0], 0.9)
        "tier" -> pulls.add(Pull(i[0], TIER_CENTRE[a[0]], TIER_WEIGHT))
        "king" -> {
            var champ = i[0]
            for (k in 1 until i.size) if (a[k - 1] == 1) {
                beat(i[k], champ, 1.0)
                champ = i[k]
            } else beat(champ, i[k], 1.0)
        }
        "blitz" -> if (a[0] < 0) beat(i[0], i[1], 0.5, 0.5) else {
            val slow = min(1.0, max(0.0, (a[1] - 700).toDouble() / (BLITZ_MS - 700)))
            beat(i[a[0]], i[1 - a[0]], 0.8, 0.97 - 0.25 * slow)
        }
        "blind" -> for (x in i.indices) for (y in i.indices)
            if (a[x] < a[y]) beat(i[x], i[y], if (a[y] - a[x] == 1) 0.4 else 0.7)
    }
    return Evidence(pairs, pulls)
}

class Fit(val mean: DoubleArray, val cov: Array<DoubleArray>)

private fun sigmoid(d: Double) = 1 / (1 + exp(-d))

fun fit(n: Int, rounds: List<Round>): Fit {
    val e = evidence(rounds)
    val mean = DoubleArray(n)
    var cov = emptyArray<DoubleArray>()
    for (iter in 0 until 30) {
        val grad = DoubleArray(n) { -mean[it] / PRIOR_VAR }
        val h = Array(n) { r -> DoubleArray(n) { c -> if (r == c) 1 / PRIOR_VAR else 0.0 } }
        for (o in e.pairs) {
            val s = sigmoid(mean[o.x] - mean[o.y])
            grad[o.x] += o.w * (o.p - s)
            grad[o.y] -= o.w * (o.p - s)
            val k = o.w * s * (1 - s)
            h[o.x][o.x] += k
            h[o.y][o.y] += k
            h[o.x][o.y] -= k
            h[o.y][o.x] -= k
        }
        for (o in e.pulls) {
            grad[o.x] += o.w * (o.t - mean[o.x])
            h[o.x][o.x] += o.w
        }
        cov = invert(h)
        var biggest = 0.0
        for (r in 0 until n) {
            var step = 0.0
            for (c in 0 until n) step += cov[r][c] * grad[c]
            step = max(-2.0, min(2.0, step))
            mean[r] += step
            biggest = max(biggest, abs(step))
        }
        if (biggest < 1e-9) break
    }
    return Fit(mean, cov)
}

private fun invert(a: Array<DoubleArray>): Array<DoubleArray> {
    val n = a.size
    val inv = Array(n) { r -> DoubleArray(n) { c -> if (r == c) 1.0 else 0.0 } }
    for (k in 0 until n) {
        val d = a[k][k]
        for (c in 0 until n) {
            a[k][c] /= d
            inv[k][c] /= d
        }
        for (r in 0 until n) {
            val f = a[r][k]
            if (r == k || f == 0.0) continue
            for (c in 0 until n) {
                a[r][c] -= f * a[k][c]
                inv[r][c] -= f * inv[k][c]
            }
        }
    }
    return inv
}

fun rank(n: Int, rounds: List<Round>, f: Fit = fit(n, rounds)): List<Int> {
    // Rounded, so that equal scores tie on every platform instead of being split by float noise.
    val score = DoubleArray(n) { floor(f.mean[it] * 1e7 + 0.5) }
    val order = (0 until n).sortedWith(compareByDescending<Int> { score[it] }.thenBy { it }).toMutableList()
    rounds.find { it.g == FINAL }?.let { last ->
        val win = order.indexOf(last.i[last.a[0]])
        val lose = order.indexOf(last.i[1 - last.a[0]])
        if (win > lose) order[win] = order[lose].also { order[lose] = order[win] }
    }
    return order
}

/** mulberry32 */
class Rng(seed: Int) {
    private var s = seed
    operator fun invoke(): Double {
        s += 0x6d2b79f5
        var t = (s xor (s ushr 15)) * (1 or s)
        t = (t + (t xor (t ushr 7)) * (61 or t)) xor t
        return (t xor (t ushr 14)).toUInt().toDouble() / 4294967296.0
    }
}

private class Play(val weight: Double, val early: Double, val min: Int, val max: Int)

private val PLAY = mapOf(
    "duel" to Play(3.0, 0.7, 2, 99),
    "tug" to Play(2.0, 0.7, 2, 99),
    "best" to Play(3.0, 2.0, 4, 99),
    "slot" to Play(2.0, 0.0, 4, 99),
    "tier" to Play(1.2, 1.5, 2, 3),
    "king" to Play(1.5, 0.0, 4, 2),
    "blitz" to Play(1.5, 0.7, 2, 99),
    "blind" to Play(1.5, 1.5, 5, 1),
)

/** JavaScript's Math.round for positive numbers. */
private fun round(x: Double) = floor(x + 0.5).toInt()

fun maxRounds(n: Int) = min(24, max(7, round(4 + n * 0.75)))
private fun targetPairs(n: Int) = round(n * log2(n.toDouble()) * 0.9)

fun progress(n: Int, rounds: List<Round>): Double {
    if (rounds.any { it.g == FINAL }) return 1.0
    val e = evidence(rounds)
    val done = max(rounds.size.toDouble() / maxRounds(n), (e.pairs.size + e.pulls.size).toDouble() / targetPairs(n))
    return min(1.0, done) * 0.95
}

/** The next card, or null once the final has been played. */
fun next(n: Int, games: List<String>, rounds: List<Round>, rand: Rng): Question? {
    if (rounds.any { it.g == FINAL }) return null
    val f = fit(n, rounds)
    if (progress(n, rounds) >= 0.95) return Question(FINAL, shuffle(rank(n, rounds, f).take(2), rand))

    val seen = IntArray(n)
    for (r in rounds) for (k in r.i) seen[k]++
    val met = HashMap<Int, Int>()
    for (o in evidence(rounds).pairs) met.merge(min(o.x, o.y) * n + max(o.x, o.y), 1, Int::plus)
    val covered = seen.count { it > 0 }.toDouble() / n
    val last = rounds.lastOrNull()
    val g = pickGame(n, games, rounds, covered, rand)

    val order = rank(n, rounds, f)
    val place = IntArray(n)
    order.forEachIndexed { pos, k -> place[k] = pos }
    fun fresh(k: Int) = if (last != null && k in last.i) 0.6 else 1.0

    val gain = Array(n) { DoubleArray(n) }
    for (x in 0 until n) for (y in x + 1 until n) {
        val p = sigmoid(f.mean[x] - f.mean[y])
        val v = f.cov[x][x] + f.cov[y][y] - 2 * f.cov[x][y]
        val top = if (covered < 1) 0.0 else 1 - (place[x] + place[y]).toDouble() / (2 * (n - 1))
        val again = 0.5.pow(met[x * n + y] ?: 0)
        val s = 0.5 * ln(1 + p * (1 - p) * v) * (1 + 0.8 * top) * again * fresh(x) * fresh(y)
        gain[x][y] = s * (0.85 + 0.3 * rand())
        gain[y][x] = gain[x][y]
    }

    if (g == "tier" || g == "slot") {
        var x = 0
        var bestScore = -1.0
        for (k in 0 until n) {
            val s = f.cov[k][k] * fresh(k) * (0.9 + 0.2 * rand())
            if (s > bestScore) {
                bestScore = s
                x = k
            }
        }
        if (g == "tier") return Question(g, listOf(x))
        val rungs = order.filter { it != x }
        val step = max(1, rungs.size / 4)
        val mid = min(rungs.size - 1 - step, max(step, place[x]))
        return Question(g, listOf(x, rungs[mid - step], rungs[mid], rungs[mid + step]))
    }
    if (g == "king") {
        val champ = order[0]
        val rest = order.filter { it != champ }.sortedWith(compareByDescending<Int> { gain[champ][it] }.thenBy { it })
        return Question(g, listOf(champ) + rest.take(3))
    }

    val size = when (g) { "best" -> 4; "blind" -> 5; else -> 2 }
    var a = 0
    var b = 1
    for (x in 0 until n) for (y in x + 1 until n) if (gain[x][y] > gain[a][b]) {
        a = x
        b = y
    }
    val group = mutableListOf(a, b)
    while (group.size < size) {
        var add = -1
        var most = -1.0
        for (k in 0 until n) {
            if (k in group) continue
            var s = 0.0
            for (m in group) s += gain[k][m]
            if (s > most) {
                most = s
                add = k
            }
        }
        group.add(add)
    }
    return Question(g, shuffle(group, rand))
}

private fun pickGame(n: Int, games: List<String>, rounds: List<Round>, covered: Double, rand: Rng): String {
    val last = rounds.lastOrNull()?.g
    fun weigh(g: String): Double {
        val p = PLAY.getValue(g)
        if (g !in games || n < p.min || rounds.count { it.g == g } >= p.max) return 0.0
        return p.weight * (if (covered < 0.6) p.early else 1.0)
    }
    var w = GAMES.map { if (it == last) 0.0 else weigh(it) }
    if (w.all { it == 0.0 }) w = GAMES.map(::weigh)
    var r = rand() * w.fold(0.0) { s, x -> s + x }
    for (k in GAMES.indices) {
        if (w[k] == 0.0) continue
        r -= w[k]
        if (r < 0) return GAMES[k]
    }
    return "duel"
}

private fun shuffle(list: List<Int>, rand: Rng): List<Int> {
    val out = list.toMutableList()
    for (k in out.size - 1 downTo 1) {
        val j = floor(rand() * (k + 1)).toInt()
        out[k] = out[j].also { out[j] = out[k] }
    }
    return out
}
