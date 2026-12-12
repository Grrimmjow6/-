package com.shasha.player.data

import android.content.Context
import android.util.Log
import com.shasha.player.core.Http
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import java.io.File
import java.security.MessageDigest

class LibraryRepository(private val context: Context, private val scope: CoroutineScope) {
    private val dbFile = File(context.filesDir, "library.json")
    private val _db = MutableStateFlow(load())
    val db: StateFlow<LibraryDb> = _db.asStateFlow()

    val scanning = MutableStateFlow(false)
    val scanStatus = MutableStateFlow("")

    val titles: StateFlow<List<Title>> = _db.map { buildTitles(it) }
        .stateIn(scope, SharingStarted.Eagerly, buildTitles(_db.value))

    private var saveJob: Job? = null

    private fun load(): LibraryDb = try {
        if (dbFile.exists()) Http.json.decodeFromString(LibraryDb.serializer(), dbFile.readText()) else LibraryDb()
    } catch (e: Exception) {
        Log.e("Library", "load failed", e); LibraryDb()
    }

    private fun scheduleSave() {
        saveJob?.cancel()
        saveJob = scope.launch(Dispatchers.IO) {
            delay(600)
            saveNow()
        }
    }

    @Synchronized
    fun saveNow() {
        try {
            val tmp = File(dbFile.parentFile, "library.json.tmp")
            tmp.writeText(Http.json.encodeToString(LibraryDb.serializer(), _db.value))
            tmp.renameTo(dbFile)
        } catch (e: Exception) {
            Log.e("Library", "save failed", e)
        }
    }

    fun update(block: (LibraryDb) -> LibraryDb) {
        _db.update(block)
        scheduleSave()
    }

    // ---------- Files ----------
    fun file(id: String): VideoFile? = _db.value.files.firstOrNull { it.id == id }
    fun fileByUri(uri: String): VideoFile? = _db.value.files.firstOrNull { it.uri == uri }
    fun meta(key: String?): Meta? = key?.let { _db.value.metas[it] }

    fun updateFile(id: String, block: (VideoFile) -> VideoFile) = update { db ->
        db.copy(files = db.files.map { if (it.id == id) block(it) else it })
    }

    fun putMeta(meta: Meta) = update { it.copy(metas = it.metas + (meta.key to meta)) }

    // ---------- Watch state ----------
    fun watch(id: String): WatchState? = _db.value.watch[id]

    fun setWatch(id: String, pos: Long, dur: Long) {
        if (dur <= 0) return
        val finished = pos >= dur * 0.92 || dur - pos < 60_000 && dur > 300_000
        update { it.copy(watch = it.watch + (id to WatchState(if (finished) 0 else pos, dur, System.currentTimeMillis(), finished))) }
    }

    fun markWatched(id: String, watched: Boolean) = update {
        val w = it.watch[id] ?: WatchState()
        it.copy(watch = it.watch + (id to w.copy(finished = watched, positionMs = 0, updatedAt = System.currentTimeMillis())))
    }

    fun fileSettings(id: String): FileSettings = _db.value.fileSettings[id] ?: FileSettings()
    fun setFileSettings(id: String, block: (FileSettings) -> FileSettings) = update {
        it.copy(fileSettings = it.fileSettings + (id to block(it.fileSettings[id] ?: FileSettings())))
    }

    fun toggleFavorite(key: String) = update {
        it.copy(favorites = if (key in it.favorites) it.favorites - key else it.favorites + key)
    }

    // ---------- Sources ----------
    fun addSmb(server: SmbServer) = update { db -> db.copy(smbServers = db.smbServers.filter { it.id != server.id } + server) }
    fun removeSmb(id: String) = update { db ->
        val srv = db.smbServers.firstOrNull { it.id == id }
        db.copy(
            smbServers = db.smbServers.filter { it.id != id },
            files = if (srv != null) db.files.filterNot { it.uri.startsWith(srv.rootUrl()) } else db.files
        )
    }

    fun addFolder(path: String) = update { it.copy(extraFolders = (it.extraFolders + path).distinct(), hiddenFolders = it.hiddenFolders - path) }
    fun hideFolder(path: String) = update { db ->
        db.copy(hiddenFolders = (db.hiddenFolders + path).distinct(), files = db.files.filterNot { it.uri.removePrefix("file://").startsWith(path) })
    }

    /** Add (or refresh) a single file, e.g. opened from a file browser. Returns its id. */
    fun ensureFile(uri: String, name: String, size: Long, folder: String): VideoFile {
        fileByUri(uri)?.let { return it }
        val vf = newFile(uri, name, size, folder)
        update { it.copy(files = it.files + vf) }
        return vf
    }

    fun mergeScan(found: List<VideoFile>, scannedPrefixes: List<String>) = update { db ->
        val byUri = db.files.associateBy { it.uri }
        val foundUris = found.map { it.uri }.toHashSet()
        val kept = db.files.filter { f -> f.uri in foundUris || scannedPrefixes.none { p -> f.uri.startsWith(p) } }
        val keptUris = kept.map { it.uri }.toHashSet()
        val added = found.filter { it.uri !in keptUris }
        val refreshed = kept.map { old -> found.firstOrNull { it.uri == old.uri }?.let { n -> old.copy(size = n.size) } ?: old }
        db.copy(files = refreshed + added.map { byUri[it.uri] ?: it })
    }

    // ---------- Grouping ----------
    fun titleKeyOf(f: VideoFile): String = f.metaKey ?: if (f.parsed.isShow)
        "local:show:" + FilenameParser.normalize(f.parsed.title.ifBlank { f.folder })
    else "local:movie:" + f.id

    private fun buildTitles(db: LibraryDb): List<Title> {
        val hidden = db.hiddenFolders
        return db.files.asSequence()
            .filter { f -> hidden.none { f.uri.removePrefix("file://").startsWith(it) } }
            .groupBy { titleKeyOf(it) }
            .map { (key, files) ->
                val meta = db.metas[key]
                val first = files.first()
                val isShow = meta?.isShow ?: first.parsed.isShow
                val sorted = if (isShow) files.sortedWith(compareBy({ it.season ?: it.parsed.season ?: 1 }, { it.episode ?: it.parsed.episode ?: 0 }, { it.name }))
                else files.sortedBy { it.name }
                Title(
                    key = key,
                    meta = meta,
                    files = sorted,
                    isShow = isShow,
                    isAnime = meta?.isAnime ?: first.parsed.isAnime,
                    displayTitle = meta?.title?.ifBlank { null } ?: first.parsed.title.ifBlank { first.name.substringBeforeLast('.') },
                    year = meta?.year ?: first.parsed.year,
                    lastActivity = files.maxOf { db.watch[it.id]?.updatedAt ?: 0L },
                    addedAt = files.maxOf { it.addedAt },
                )
            }
            .sortedByDescending { it.addedAt }
    }

    companion object {
        fun idFor(uri: String): String {
            val md = MessageDigest.getInstance("SHA-1").digest(uri.toByteArray())
            return md.take(10).joinToString("") { "%02x".format(it) }
        }

        fun newFile(uri: String, name: String, size: Long, folder: String): VideoFile {
            val folderName = folder.trimEnd('/').substringAfterLast('/')
            val parsed = FilenameParser.parse(name, folderName)
            return VideoFile(
                id = idFor(uri), uri = uri, name = name, size = size, folder = folder,
                addedAt = System.currentTimeMillis(), parsed = parsed,
                season = parsed.season ?: if (parsed.isShow) 1 else null, episode = parsed.episode,
            )
        }
    }
}
