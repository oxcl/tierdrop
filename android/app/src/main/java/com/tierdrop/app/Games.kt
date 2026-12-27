package com.tierdrop.app

import kotlin.math.abs
import kotlin.math.roundToInt
import kotlin.math.sign
import kotlinx.serialization.Serializable

/** What the second number of an outcome says. */
enum class Means { Place, Fate, Price, Tier, Streak }

/** The same games as on the website, in web/lib/games.ts. */
enum class Game(val id: String, val title: String, val line: String, val min: Int, val means: Means) {
    Knockout("knockout", "Knockout", "Two in, one stays. Down to a winner.", 4, Means.Place),
    Fmk("fmk", "Fuck, Marry, Kill", "Three at a time. No skipping.", 3, Means.Fate),
    Team("team", "$15 team", "Fifteen dollars. Three stars, or a crowd?", 10, Means.Price),
    Last("last", "Last one standing", "Nine in the room. Send one home at a time.", 9, Means.Place),
    Rank("rank", "Rank them", "One by one. Move them as often as you like.", 10, Means.Place),
    Mini("mini", "Mini tier list", "S to D, the classic. Only quicker.", 5, Means.Tier),
    King("king", "King of the hill", "The winner stays. How long can they last?", 4, Means.Streak);

    companion object { fun of(id: String?) = entries.find { it.id == id } }
}

val FATES = listOf("Fuck", "Marry", "Kill")
val TIERS = listOf("S", "A", "B", "C", "D")

/** src is a path on the website, or a file on this phone. at is what to keep in view when cropping, like "50% 25%".
 * wide ones are shown whole, on black. tiny is a blurred preview that comes along. */
@Serializable
data class Shot(val src: String, val at: String? = null, val tiny: String? = null, val wide: Boolean = false, val by: String? = null, val licence: String? = null, val page: String? = null)

@Serializable
data class Pic(
    val name: String, val src: String, val at: String? = null, val tiny: String? = null, val wide: Boolean = false, val more: List<Shot> = emptyList(),
    val by: String? = null, val licence: String? = null, val page: String? = null,
) {
    val shots get() = listOf(Shot(src, at, tiny, wide, by, licence, page)) + more

    companion object { fun of(name: String, shots: List<Shot>) = shots[0].run { Pic(name, src, at, tiny, wide, shots.drop(1), by, licence, page) } }
}

@Serializable
data class PhotoSet(val id: String, val title: String, val author: String? = null, val authorId: String? = null, val plays: Int = 0, val pics: List<Pic>, val top: Top? = null)

/** Whoever wins most often in a set, and in how many percent of the games. */
@Serializable
data class Top(val name: String, val src: String, val at: String? = null, val wide: Boolean = false, val share: Int) {
    val pic get() = Pic(name, src, at, wide = wide)
}

/** Enough of a set to show it on the front page. [heat] is how often it was played lately, [faces] are the first few in it. */
@Serializable
data class SetCard(val id: String, val title: String, val author: String? = null, val authorId: String? = null, val plays: Int = 0, val cover: Shot, val count: Int, val heat: Int = 0, val created: Long = 0, val faces: List<Pic> = emptyList(), val top: Top? = null) {
    /** What's true and worth saying about it in a few words. */
    val about get() = if (plays > 0) times(plays) else if (author != null && author != "Guest") "by $author" else "$count to pick from"
}
fun card(s: PhotoSet) = SetCard(s.id, s.title, s.author, s.authorId, s.plays, s.pics[0].shots[0], s.pics.size, faces = s.pics.take(6))
fun times(n: Int) = if (n == 1) "1 play" else if (n < 1000) "$n plays" else "%.${if (n < 10_000) 1 else 0}fk plays".format(java.util.Locale.ROOT, n / 1000f).replace(".0k", "k")

/** A finished game that's on the website. An outcome is a list of [which one, what happened to it]. */
@Serializable
data class Shared(
    val id: String, val game: String, val name: String, val userId: String, val set: PhotoSet, val deal: List<Int>, val outcome: List<List<Int>>,
    /** Per part of the outcome: how many percent of people had it the same way. */
    val crowd: List<Int?>,
)

/** How alike two people's outcomes of the same deal are, 0 to 100. */
fun alike(game: Game, a: List<List<Int>>, b: List<List<Int>>): Int {
    if (game == Game.Knockout || game == Game.King) return if (a[0][0] == b[0][0]) 100 else 0
    val theirs = b.associate { it[0] to it[1] }
    val both = a.filter { it[0] in theirs }
    if (game == Game.Team) return (200f * both.size / (a.size + b.size)).roundToInt()
    if (both.isEmpty()) return 0
    if (game == Game.Fmk) return (100f * both.count { theirs[it[0]] == it[1] } / both.size).roundToInt()
    // Of every two, how often they're the same way round. Being in the same tier for one and not the other counts half.
    var same = 0f
    var all = 0
    for (x in both.indices) for (y in x + 1 until both.size) {
        val mine = (both[x][1] - both[y][1]).sign
        val other = (theirs.getValue(both[x][0]) - theirs.getValue(both[y][0])).sign
        same += 1 - abs(mine - other) / 2f
        all++
    }
    return if (all == 0) 100 else (100 * same / all).roundToInt()
}

/** How two people who got the same photos compare, in one line. */
fun versus(game: Game, set: PhotoSet, mine: List<List<Int>>, vs: Shared): String {
    val guest = vs.name == "Guest"
    if (game == Game.Knockout || game == Game.King) {
        val them = if (guest) "Your friend" else vs.name
        return if (alike(game, mine, vs.outcome) == 100) "$them picked the same one!" else "$them picked ${set.pics[vs.outcome[0][0]].name.ifEmpty { "someone else" }}"
    }
    val same = alike(game, mine, vs.outcome)
    return "$same% the same as ${if (guest) "your friend" else vs.name}${if (same == 100) ". Scary." else if (same < 35) ". Who's wrong?" else ""}"
}

private val NOISE = Regex("""\b(\d{2,4}x\d{2,4}|logo|icon|copy|final|png|jpe?g|hd|4k|wallpaper)\b|\(\d+\)""", RegexOption.IGNORE_CASE)
private val CAMERA = Regex("""^(img|dsc|dcim|pxl|mvimg|image|photo|picture|screen ?shot|whatsapp|signal|unnamed|download|untitled|received|fb)\b""", RegexOption.IGNORE_CASE)
private val CODE = Regex("""\b(?=\w*\d)[0-9a-f]{8,}\b""", RegexOption.IGNORE_CASE)

/** "pedro-pascal_1200x800.jpg" says who it is. "IMG_4032.jpg" doesn't. */
fun nameFrom(file: String): String {
    val s = file.replace(Regex("""\.\w+$"""), "").replace(Regex("""[_\-.+]+"""), " ").replace(NOISE, " ").replace(Regex("""\s+"""), " ").trim()
    if (!Regex("""\p{L}{2}""").containsMatchIn(s) || CAMERA.containsMatchIn(s) || CODE.containsMatchIn(s)) return ""
    return s.take(40).replace(Regex("""(^|\s)\p{Ll}""")) { it.value.uppercase() }.trim()
}

/** "Jennie 1" and "Jennie 2" are two photos of Jennie, and so are two called "Jennie". "iPhone 15" and "iPhone 16" are two phones. */
fun together(pics: List<Pic>): List<Pic> {
    fun base(p: Pic) = p.name.replace(Regex(""" \d{1,2}$"""), "")
    fun number(p: Pic) = p.name.drop(base(p).length).trim().toIntOrNull() ?: 1
    val groups = pics.filter { it.name.isNotEmpty() }.groupBy(::base).filterValues { g ->
        g.size > 1 && (g.distinctBy { it.name }.size == 1 || g.map(::number).sorted().withIndex().all { (k, n) -> n == k + 1 })
    }
    return pics.mapNotNull { p ->
        val g = groups[base(p)]?.takeIf { p.name.isNotEmpty() } ?: return@mapNotNull p
        if (p == g[0]) Pic.of(base(p), g.sortedBy(::number).flatMap { it.shots }) else null
    }
}
