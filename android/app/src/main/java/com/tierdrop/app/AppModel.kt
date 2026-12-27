package com.tierdrop.app

import android.app.Application
import android.net.Uri
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.launch

/** What the set on this phone is called, for everything that asks for an id. */
const val MINE = "mine"

sealed interface Screen {
    data object Home : Screen
    data object Create : Screen
    data object You : Screen
    data object Credits : Screen
    /** [deal] and [vs] are there when a friend's game is played again. [key] makes a new game out of the same choice. */
    data class Play(val set: PhotoSet, val game: Game, val pics: List<Pic>, val vs: Shared? = null, val key: Int = 0) : Screen
    data class Result(val id: String) : Screen
    data class Tug(val code: String, val set: String) : Screen
}

class AppModel(app: Application) : AndroidViewModel(app) {
    val api = (app as TierdropApp).api
    val sounds = (app as TierdropApp).sounds
    val own = OwnPhotos(app)
    val stack = mutableStateListOf<Screen>(Screen.Home)
    var ours by mutableStateOf(emptyList<PhotoSet>())
        private set
    var others by mutableStateOf(emptyList<SetCard>())
        private set
    var mine by mutableStateOf(own.load())
        private set
    /** The set the games on the home screen are played with. */
    var set by mutableStateOf<PhotoSet?>(null)
        private set
    /** Something to say on the home screen, like why it's empty. */
    var note by mutableStateOf<String?>(null)
    private var ready = false

    init { load() }

    fun load() = viewModelScope.launch {
        note = null
        if (ours.isEmpty()) api.keptSets()?.let(::show)
        try { show(api.sets()) } catch (e: Exception) { if (ours.isEmpty()) note = e.say() }
    }
    private fun show(s: Sets) {
        ours = s.ours
        others = s.sets
        if (!ready) { ready = true; if (set == null) set = mine ?: s.ours.firstOrNull() }
        else s.ours.find { it.id == set?.id }?.let { set = it }
    }

    fun open(s: Screen) { if (stack.last() != s) stack.add(s) }
    fun replace(s: Screen) { stack[stack.lastIndex] = s }
    fun back() { if (stack.size > 1) stack.removeAt(stack.lastIndex) }
    fun home() { while (stack.size > 1) stack.removeAt(stack.lastIndex) }

    private suspend fun find(id: String) = if (id == MINE) mine else ours.find { it.id == id } ?: api.set(id)

    fun choose(id: String) = viewModelScope.launch { note = null; try { set = find(id) } catch (e: Exception) { note = e.say() } }

    fun play(s: PhotoSet, game: Game, vs: Shared? = null) = open(Screen.Play(s, game, vs?.deal?.map { s.pics[it] } ?: s.pics.shuffled(), vs))
    fun again(p: Screen.Play) = replace(p.copy(pics = p.vs?.deal?.map { d -> p.set.pics[d] } ?: p.set.pics.shuffled(), key = p.key + 1))

    fun tug(set: String) = open(Screen.Tug(String(CharArray(5) { "BCDFGHJKLMNPQRSTVWXZ".random() }), set))

    /** Keeps what someone made on this phone, and gets it ready to play. */
    fun keep(s: PhotoSet?) {
        mine = s
        if (s != null) set = s else if (set?.id == MINE) set = ours.firstOrNull()
        viewModelScope.launch { own.keep(s) }
    }

    /** The set from this phone is on the website now, so that's the one to play with. */
    fun published(id: String) = viewModelScope.launch {
        home()
        try { set = api.set(id) } catch (e: Exception) { note = e.say() }
        keep(null)
        load()
    }

    /** Opens a link from the website: /set/<id>, /set/<id>/<game>?vs=<result>, /r/<result> or /t/<code>. */
    fun link(uri: Uri) {
        val (kind, id) = uri.pathSegments.takeIf { it.size >= 2 } ?: return
        when (kind) {
            "r" -> open(Screen.Result(id))
            "t" -> open(Screen.Tug(id, uri.getQueryParameter("set") ?: set?.id?.takeIf { it != MINE } ?: "women"))
            "set" -> viewModelScope.launch {
                home()
                try {
                    val s = find(id) ?: return@launch
                    set = s
                    ready = true
                    val game = Game.of(uri.pathSegments.getOrNull(2)) ?: return@launch
                    val vs = uri.getQueryParameter("vs")?.let { v -> runCatching { api.result(v) }.getOrNull() }?.takeIf { it.set.id == s.id && it.game == game.id }
                    if (s.pics.size >= game.min) play(s, game, vs)
                } catch (e: Exception) { note = e.say() }
            }
        }
    }
}
