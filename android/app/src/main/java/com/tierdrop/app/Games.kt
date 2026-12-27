package com.tierdrop.app

import kotlin.math.abs
import kotlin.math.roundToInt
import kotlin.math.sign
import kotlinx.serialization.Serializable

/** What the second number of an outcome says. */
enum class Means { Place, Mark, Price, Tier, Streak }

/** Something that can happen to someone. [worth] is how much that says they're liked, from 0 to 1. */
class Mark(val label: String, val color: Long, val worth: Double)

private const val PINK = 0xFFFF3D7F
private const val GOLD = 0xFFFFC53D
private const val GREY = 0xFF5B6078
private const val GREEN = 0xFF1F9D55
private const val ORANGE = 0xFFFF9A3D
private const val PURPLE = 0xFF7C4DFF

/** For "Who would…?". Results remember which one by its place, so only ever add at the end, and on the website too. */
val ASKS = listOf(
    "survive a zombie apocalypse" to "Survivor", "get you into trouble" to "Trouble", "win in a fight" to "Fighter", "steal your fries" to "Fry thief", "secretly run the world" to "Boss",
    "cry at the end of a film" to "Softie", "be living a double life" to "Spy", "make the best villain" to "Villain", "be your best friend" to "Bestie", "ghost you" to "Ghost",
)
/** Which question comes first. It follows from who's in it, so two friends who are dealt the same get the same questions. */
fun askFrom(pics: List<Pic>) = pics.map { it.src }.sorted().joinToString("").fold(0) { sum, c -> (sum * 31 + c.code) % 9973 } % ASKS.size
val WHEEL = listOf("Soulmate", "Roommate", "Nemesis")

/** The same games as on the website, in web/lib/games.ts. [round] and [alone] are how many it gets in a mix, and on its own. */
enum class Game(val id: String, val title: String, val line: String, val min: Int, val means: Means, val round: Int, val alone: Int, val marks: List<Mark> = emptyList()) {
    Knockout("knockout", "Knockout", "Two in, one stays. Down to a winner.", 4, Means.Place, 4, 8),
    Fmk("fmk", "Fuck, Marry, Kill", "Three people. No skipping.", 3, Means.Mark, 3, 9, listOf(Mark("Fuck", PINK, .9), Mark("Marry", GOLD, 1.0), Mark("Kill", GREY, .0))),
    Smash("smash", "Smash or pass", "Swipe right, or don't.", 4, Means.Mark, 5, 12, listOf(Mark("Smash", PINK, .95), Mark("Pass", GREY, .1))),
    Save("save", "Save one", "Four of them. Three seconds.", 4, Means.Mark, 12, 20, listOf(Mark("Saved", GREEN, .95))),
    Likely("likely", "Who would…?", "Trust your gut.", 4, Means.Mark, 12, 20, ASKS.map { Mark(it.second, PURPLE, .5) }),
    Last("last", "Who leaves?", "Half of them have to go.", 4, Means.Place, 6, 9),
    Wheel("wheel", "Stop the wheel", "Luck picks your soulmate.", 4, Means.Mark, 9, 9, WHEEL.zip(listOf(PINK, PURPLE, GREY)) { name, color -> Mark(name, color, .5) }),
    Rated("rated", "Overrated?", "Or underrated? Say it.", 4, Means.Mark, 4, 10, listOf(Mark("Underrated", GREEN, .8), Mark("Overrated", ORANGE, .2))),
    Team("team", "$15 team", "Fifteen dollars. Big names, or a crowd?", 10, Means.Price, 10, 15),
    Rank("rank", "Rank them", "Best to worst. Move them as often as you like.", 4, Means.Place, 4, 8),
    Mini("mini", "Mini tier list", "S to D. Defend your choices.", 5, Means.Tier, 5, 8),
    King("king", "King of the hill", "The winner stays. How long can they last?", 4, Means.Streak, 5, 10);

    /** Whether it ends with one winner, who comes first in the outcome. */
    val crowns get() = this == Knockout || this == Rank || this == King

    /** What to write on someone, and its colour. [at] is where they are in the outcome. */
    fun mark(v: Int, at: Int): Pair<String, Long?> = when {
        marks.isNotEmpty() -> marks[v].label to marks[v].color
        // Old results have places here. The first one stayed then, too.
        this == Last -> if (v == 1) "Stays" to GREEN else "Out" to GREY
        means == Means.Price -> "$$v" to GREEN
        means == Means.Streak -> "$v in a row" to null
        else -> (if (this == Knockout && at > 1) "3–4" else "$v") to null
    }
    /** How many photos next to each other when showing an outcome. */
    fun across(n: Int) = when (this) { Rated -> 2; Fmk, Last, Likely, Wheel, Save -> 3; else -> if (n > 5) minOf(5, (n + 1) / 2) else n }

    companion object { fun of(id: String?) = entries.find { it.id == id } }
}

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
data class PhotoSet(val id: String, val title: String, val author: String? = null, val authorId: String? = null, val plays: Int = 0, val pics: List<Pic>, val top: Top? = null, val mix: List<String> = emptyList()) {
    /** What it's played with, in order. Whoever made the set chose that. */
    val games get() = mix.mapNotNull(Game::of).filter { it.min <= pics.size }.distinct().ifEmpty { listOf(Game.Fmk, Game.Knockout) }
}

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

/** How alike two people's outcomes of the same deal are, 0 to 100. */
fun alike(game: Game, a: List<List<Int>>, b: List<List<Int>>): Int {
    if (game == Game.Knockout || game == Game.King) return if (a[0][0] == b[0][0]) 100 else 0
    val theirs = b.associate { it[0] to it[1] }
    val both = a.filter { it[0] in theirs }
    if (game == Game.Team) return (200f * both.size / (a.size + b.size)).roundToInt()
    if (both.isEmpty()) return 0
    if (game.marks.isNotEmpty() || game == Game.Last) return (100f * both.count { theirs[it[0]] == it[1] } / a.size).roundToInt()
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
