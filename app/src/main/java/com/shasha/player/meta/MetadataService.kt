package com.shasha.player.meta

import android.content.Context
import android.util.Log
import com.shasha.player.core.Prefs
import com.shasha.player.data.EpisodeMeta
import com.shasha.player.data.FilenameParser
import com.shasha.player.data.LibraryRepository
import com.shasha.player.data.Meta
import com.shasha.player.data.ParsedName
import com.shasha.player.data.VideoFile
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext

class MetadataService(private val context: Context, private val prefs: Prefs, private val library: LibraryRepository) {
    private val mutex = Mutex()

    private fun tmdb(): Tmdb? = prefs.tmdbKey.trim().takeIf { it.isNotEmpty() }?.let { Tmdb(it, prefs.metaLanguage) }

    data class Candidate(
        val source: String, val id: Int, val isShow: Boolean, val title: String, val year: Int?,
        val poster: String?, val subtitle: String,
    )

    /** Identify every file that has no metadata yet. */
    suspend fun identifyAll(progress: (String) -> Unit = {}) = mutex.withLock {
        withContext(Dispatchers.IO) {
            val files = library.db.value.files.filter { it.metaKey == null && !it.manual }
            val groups = files.groupBy { Triple(FilenameParser.normalize(it.parsed.title), it.parsed.isShow, if (it.parsed.isShow) null else it.parsed.year) }
            var i = 0
            for ((k, list) in groups) {
                i++
                if (k.first.isBlank()) continue
                progress("تعريف ${list.first().parsed.title} ($i/${groups.size})")
                try {
                    val meta = resolve(list.first().parsed, list.first().folder) ?: continue
                    library.putMeta(meta)
                    val ids = list.map { it.id }.toSet()
                    library.update { db -> db.copy(files = db.files.map { if (it.id in ids) it.copy(metaKey = meta.key) else it }) }
                    if (meta.isShow) loadEpisodesFor(meta.key)
                } catch (e: Exception) {
                    Log.w("Meta", "identify failed for ${k.first}", e)
                }
            }
            // entries found without a TMDB key: upgrade them now that a key is set (Arabic titles, richer data)
            if (tmdb() != null) {
                val imdbMetas = library.db.value.metas.values.filter { it.key.startsWith("imdb:") && it.imdbId != null }
                for (m in imdbMetas) try {
                    val files = library.db.value.files.filter { it.metaKey == m.key && !it.manual }
                    if (files.isEmpty()) continue
                    val (id, show) = tmdb()!!.findByImdb(m.imdbId!!) ?: continue
                    val meta = tmdb()!!.details(id, show)
                    library.putMeta(meta)
                    val ids = files.map { it.id }.toSet()
                    library.update { db -> db.copy(files = db.files.map { if (it.id in ids) it.copy(metaKey = meta.key) else it }) }
                    if (meta.isShow) loadEpisodesFor(meta.key)
                } catch (e: Exception) { Log.w("Meta", "upgrade ${m.key}", e) }
            }
            // refresh shows whose episodes are missing
            library.db.value.metas.values.filter { it.isShow && it.episodes.isEmpty() }.forEach {
                try { loadEpisodesFor(it.key) } catch (_: Exception) {}
            }
        }
    }

    private fun similarity(a: String, b: String): Double {
        val x = FilenameParser.normalize(a); val y = FilenameParser.normalize(b)
        if (x == y) return 1.0
        if (x.isEmpty() || y.isEmpty()) return 0.0
        val xs = x.split(' ').toSet(); val ys = y.split(' ').toSet()
        val j = xs.intersect(ys).size.toDouble() / xs.union(ys).size
        val starts = if (y.startsWith(x) || x.startsWith(y)) 0.2 else 0.0
        return (j + starts).coerceAtMost(0.99)
    }

    private val genericName = Regex("""(?i)^(video|movie|film|episode|untitled|new|clip|vid|\d+)$""")

    /** Title variants to try, best first. `strict` ones need a close name match to be accepted. */
    private fun queries(p: ParsedName, folder: String?): List<Pair<String, Boolean>> {
        val out = ArrayList<Pair<String, Boolean>>()
        val seen = HashSet<String>()
        fun add(q: String, strict: Boolean) {
            val t = q.trim(); val n = FilenameParser.normalize(t)
            if (n.length >= 2 && seen.add(n)) out += t to strict
        }
        val t = p.title
        val words = t.split(' ').filter { it.isNotBlank() }
        if (t.isNotBlank() && !genericName.matches(t)) add(t, false)
        val latin = words.filter { w -> w.any { it in 'a'..'z' || it in 'A'..'Z' } }
        val arabic = words.filter { w -> w.any { it in '\u0600'..'\u06FF' } }
        if (latin.isNotEmpty() && arabic.isNotEmpty()) { add(latin.joinToString(" "), false); add(arabic.joinToString(" "), true) }
        if (words.size >= 3) add(words.drop(1).joinToString(" "), true)               // leading site / group name
        for (k in words.size - 1 downTo maxOf(2, words.size - 3)) add(words.take(k).joinToString(" "), true)  // trailing junk
        if (!folder.isNullOrBlank() && (out.isEmpty() || t.length < 3 || genericName.matches(t))) {
            val fp = FilenameParser.parse(folder.trimEnd('/').substringAfterLast('/') + ".mkv")
            add(fp.title, out.isNotEmpty())
        }
        return out
    }

    private fun accept(sim: Double, strict: Boolean, yearMatch: Boolean, hits: Int): Boolean =
        if (strict) sim >= 0.6 || (yearMatch && sim >= 0.4)
        else sim >= 0.25 || yearMatch || hits <= 2

    private suspend fun resolve(p: ParsedName, folder: String?): Meta? {
        val t = tmdb()
        val title = p.title
        if (p.isAnime && prefs.useAniList) {
            val tm = t?.let { try { bestTmdb(it, title, p.year, p.isShow, false) } catch (e: Exception) { null } }
            if (tm != null) return tm
            val ani = try { AniList.search(title) } catch (e: Exception) { emptyList() }
                .maxByOrNull { similarity(title, it.romaji ?: "").coerceAtLeast(similarity(title, it.english ?: "")) }
            if (ani != null) {
                if (t != null) {
                    val eng = ani.english ?: ani.romaji
                    if (eng != null) try { bestTmdb(t, eng, ani.year, ani.format != "MOVIE", false)?.let { return it.copy(isAnime = true) } } catch (_: Exception) {}
                }
                return AniList.details(ani.id)
            }
        }
        val qs = queries(p, folder)
        val kind = if (p.isShow) true else null
        if (t != null) for ((q, strict) in qs) {
            try { bestTmdb(t, q, p.year, kind, strict)?.let { return it } } catch (e: Exception) { Log.w("Meta", "tmdb '$q'", e); break }
        }
        if (p.isShow) {
            try { TvMaze.find(title)?.let { return it } } catch (_: Exception) {}
            if (prefs.useAniList) try { AniList.search(title).firstOrNull()?.let { if (similarity(title, it.romaji ?: it.title) > 0.6) return AniList.details(it.id) } } catch (_: Exception) {}
        }
        // no TMDB key / nothing found there: key-less IMDb based catalogue
        for ((q, strict) in qs) {
            try { bestCinemeta(q, p.year, kind, strict)?.let { return it } } catch (e: Exception) { Log.w("Meta", "cinemeta '$q'", e) }
        }
        return null
    }

    private suspend fun bestTmdb(t: Tmdb, title: String, year: Int?, isShow: Boolean?, strict: Boolean): Meta? {
        val hits = t.search(title, year, isShow)
        if (hits.isEmpty()) return null
        fun sim(h: Tmdb.Hit) = maxOf(similarity(title, h.title), similarity(title, h.original))
        val best = hits.maxByOrNull { h ->
            sim(h) * 3 +
                (if (year != null && h.year == year) 1.5 else if (year != null && h.year != null && kotlin.math.abs(h.year - year) == 1) 0.5 else 0.0) +
                kotlin.math.ln(1 + h.popularity) * 0.15
        } ?: return null
        if (!accept(sim(best), strict, year != null && best.year != null && kotlin.math.abs(best.year - year) <= 1, hits.size)) return null
        return t.details(best.id, best.isShow)
    }

    private suspend fun bestCinemeta(title: String, year: Int?, isShow: Boolean?, strict: Boolean): Meta? {
        val hits = Cinemeta.search(title, isShow)
        if (hits.isEmpty()) return null
        val best = hits.withIndex().maxByOrNull { (i, h) ->
            similarity(title, h.name) * 3 + (if (year != null && h.year == year) 1.5 else 0.0) - i * 0.05   // catalogue order ≈ popularity
        }?.value ?: return null
        if (!accept(similarity(title, best.name), strict, year != null && best.year != null && kotlin.math.abs(best.year - year) <= 1, hits.size)) return null
        return Cinemeta.details(best.imdbId, best.isShow)
    }

    /** Fetch episode lists (stills, names) for the seasons present in the library and map absolute numbering. */
    suspend fun loadEpisodesFor(metaKey: String) = withContext(Dispatchers.IO) {
        val meta = library.meta(metaKey) ?: return@withContext
        val files = library.db.value.files.filter { it.metaKey == metaKey }
        var eps = meta.episodes
        if (metaKey.startsWith("tmdb:tv:")) {
            val t = tmdb() ?: return@withContext
            val id = metaKey.substringAfterLast(':').toInt()
            val wanted = HashSet<Int>()
            val realSeasons = meta.seasons.filter { it.number > 0 }.sortedBy { it.number }
            // map absolute numbers
            for (f in files) {
                val abs = f.parsed.absoluteEpisode
                if (abs != null && f.parsed.season == null && realSeasons.isNotEmpty()) {
                    var rem = abs
                    var s = realSeasons.first().number
                    for (sm in realSeasons) {
                        if (rem <= sm.episodeCount || sm == realSeasons.last()) { s = sm.number; break }
                        rem -= sm.episodeCount
                    }
                    wanted += s
                    if (f.season != s || f.episode != rem) library.updateFile(f.id) { it.copy(season = s, episode = rem) }
                } else wanted += (f.season ?: 1)
            }
            val have = eps.map { it.season }.toSet()
            val newEps = ArrayList<EpisodeMeta>(eps)
            for (s in wanted) if (s !in have) try { newEps += t.season(id, s) } catch (e: Exception) { Log.w("Meta", "season $s", e) }
            eps = newEps.sortedWith(compareBy({ it.season }, { it.episode }))
        }
        if (eps != meta.episodes) library.putMeta(meta.copy(episodes = eps))
    }

    // ---------- manual identify ----------
    suspend fun searchCandidates(query: String, year: Int?): List<Candidate> = withContext(Dispatchers.IO) {
        val out = ArrayList<Candidate>()
        tmdb()?.let { t ->
            try {
                t.search(query, year, null).sortedByDescending { it.popularity }.take(15).forEach {
                    out += Candidate("tmdb", it.id, it.isShow, it.title, it.year, it.poster, (if (it.isShow) "مسلسل" else "فيلم") + " • TMDB")
                }
            } catch (e: Exception) { Log.w("Meta", "tmdb search", e) }
        }
        try {
            AniList.search(query).take(8).forEach {
                out += Candidate("anilist", it.id, it.format != "MOVIE", it.title, it.year, it.poster, "أنمي • AniList")
            }
        } catch (_: Exception) {}
        if (tmdb() == null) {
            try {
                Cinemeta.search(query, null).take(15).forEach {
                    out += Candidate("imdb:" + it.imdbId, 0, it.isShow, it.name, it.year, it.poster, (if (it.isShow) "مسلسل" else "فيلم") + " • IMDb")
                }
            } catch (_: Exception) {}
            try {
                TvMaze.find(query)?.let { m -> out += Candidate("tvmaze", m.key.substringAfter(':').toInt(), true, m.title, m.year, m.poster, "مسلسل • TVmaze") }
            } catch (_: Exception) {}
        }
        out
    }

    suspend fun apply(fileIds: Collection<String>, c: Candidate) = withContext(Dispatchers.IO) {
        val meta = when (c.source) {
            "tmdb" -> tmdb()!!.details(c.id, c.isShow)
            "anilist" -> AniList.details(c.id)
            else -> if (c.source.startsWith("imdb:")) Cinemeta.details(c.source.removePrefix("imdb:"), c.isShow) ?: return@withContext
            else TvMaze.byId(c.id) ?: return@withContext
        }
        library.putMeta(meta)
        val ids = fileIds.toSet()
        library.update { db -> db.copy(files = db.files.map { if (it.id in ids) it.copy(metaKey = meta.key, manual = true) else it }) }
        if (meta.isShow) loadEpisodesFor(meta.key)
    }

    fun clearMatch(fileIds: Collection<String>) {
        val ids = fileIds.toSet()
        library.update { db -> db.copy(files = db.files.map { if (it.id in ids) it.copy(metaKey = null, manual = true) else it }) }
    }

    /** Re-download everything (e.g. after changing language or adding TMDB key). */
    suspend fun refreshAll(progress: (String) -> Unit = {}) {
        library.update { db -> db.copy(files = db.files.map { if (!it.manual) it.copy(metaKey = null) else it }, metas = db.metas.filterKeys { k -> db.files.any { it.manual && it.metaKey == k } }) }
        identifyAll(progress)
    }

    fun episodeMeta(f: VideoFile): EpisodeMeta? {
        val m = library.meta(f.metaKey) ?: return null
        val s = f.season ?: 1; val e = f.episode ?: return null
        return m.episodes.firstOrNull { it.season == s && it.episode == e }
    }
}
