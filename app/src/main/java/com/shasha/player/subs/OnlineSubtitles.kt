package com.shasha.player.subs

import android.content.Context
import android.net.Uri
import android.util.Log
import com.shasha.player.core.Http
import com.shasha.player.core.Prefs
import com.shasha.player.data.FilenameParser
import com.shasha.player.data.Meta
import com.shasha.player.data.SmbManager
import com.shasha.player.data.VideoFile
import com.shasha.player.meta.arr
import com.shasha.player.meta.enc
import com.shasha.player.meta.int
import com.shasha.player.meta.obj
import com.shasha.player.meta.str
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.put
import java.io.ByteArrayInputStream
import java.io.File
import java.io.RandomAccessFile
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.util.zip.GZIPInputStream
import java.util.zip.ZipInputStream

data class OnlineSub(
    val provider: String,          // OpenSubtitles / SubDL
    val id: String,                // file_id or download url
    val release: String,
    val language: String,
    val downloads: Int = 0,
    val hashMatch: Boolean = false,
    val hearingImpaired: Boolean = false,
    val machine: Boolean = false,
    val uploader: String = "",
    val score: Double = 0.0,
)

class OnlineSubtitles(private val context: Context, private val prefs: Prefs) {
    private val osBase = "https://api.opensubtitles.com/api/v1"
    private var osToken: String? = null
    private var osDlBase: String = osBase
    private val ua = "Shasha v1.0"

    val hasProviders: Boolean get() = prefs.osApiKey.isNotBlank() || prefs.subdlKey.isNotBlank()

    data class Query(
        val title: String, val year: Int?, val season: Int?, val episode: Int?, val isShow: Boolean,
        val imdbId: String?, val tmdbId: Int?, val hash: String?, val fileName: String,
    )

    fun buildQuery(file: VideoFile?, meta: Meta?, fileName: String, hash: String?): Query {
        val p = file?.parsed ?: FilenameParser.parse(fileName)
        val isShow = meta?.isShow ?: p.isShow
        val title = when {
            meta != null && meta.originalTitle.isNotBlank() && meta.originalTitle.all { it.code < 0x0600 } -> meta.originalTitle
            meta != null && meta.title.isNotBlank() && !ArabicText.isArabic(meta.title) -> meta.title
            else -> p.title
        }
        return Query(
            title, meta?.year ?: p.year, if (isShow) (file?.season ?: p.season ?: 1) else null,
            if (isShow) (file?.episode ?: p.episode) else null, isShow, meta?.imdbId,
            meta?.tmdbId, hash, fileName,
        )
    }

    suspend fun search(q: Query, languages: List<String>): List<OnlineSub> = coroutineScope {
        val jobs = ArrayList<kotlinx.coroutines.Deferred<List<OnlineSub>>>()
        if (prefs.osApiKey.isNotBlank()) jobs += async(Dispatchers.IO) { try { searchOs(q, languages) } catch (e: Exception) { Log.w("Subs", "os", e); emptyList() } }
        if (prefs.subdlKey.isNotBlank()) jobs += async(Dispatchers.IO) { try { searchSubdl(q, languages) } catch (e: Exception) { Log.w("Subs", "subdl", e); emptyList() } }
        val all = jobs.awaitAll().flatten()
        // rank: hash match, release-name similarity, downloads, not machine-translated
        val nameTokens = tokens(q.fileName)
        all.map { s ->
            val rel = tokens(s.release)
            val sim = if (rel.isEmpty()) 0.0 else nameTokens.intersect(rel).size.toDouble() / nameTokens.union(rel).size.coerceAtLeast(1)
            val langRank = languages.indexOf(s.language.lowercase().take(2)).let { if (it < 0) 5 else it }
            s.copy(score = (if (s.hashMatch) 100.0 else 0.0) + sim * 40 + kotlin.math.ln(1.0 + s.downloads) * 2 - (if (s.machine) 15 else 0) - langRank * 30)
        }.sortedByDescending { it.score }
    }

    private fun tokens(s: String) = s.lowercase().split(Regex("""[^a-z0-9]+""")).filter { it.length > 1 }.toSet()

    // ---------------- OpenSubtitles ----------------
    private fun osHeaders(auth: Boolean = false) = buildMap {
        put("Api-Key", prefs.osApiKey.trim()); put("User-Agent", ua); put("Accept", "application/json")
        if (auth) osToken?.let { put("Authorization", "Bearer $it") }
    }

    private suspend fun osLogin() {
        if (osToken != null || prefs.osUser.isBlank()) return
        val body = buildJsonObject { put("username", prefs.osUser); put("password", prefs.osPass) }.toString()
        val r = Http.json.parseToJsonElement(Http.postJson("$osBase/login", body, osHeaders())).jsonObject
        osToken = r.str("token")
        r.str("base_url")?.let { osDlBase = "https://$it/api/v1" }
    }

    private suspend fun searchOs(q: Query, languages: List<String>): List<OnlineSub> {
        val langs = languages.joinToString(",") { osLang(it) }
        val params = StringBuilder("languages=$langs")
        if (q.hash != null) params.append("&moviehash=${q.hash}")
        when {
            q.isShow && q.tmdbId != null -> params.append("&parent_tmdb_id=${q.tmdbId}")
            q.isShow && q.imdbId != null -> params.append("&parent_imdb_id=${q.imdbId.removePrefix("tt").toIntOrNull() ?: 0}")
            !q.isShow && q.tmdbId != null -> params.append("&tmdb_id=${q.tmdbId}")
            !q.isShow && q.imdbId != null -> params.append("&imdb_id=${q.imdbId.removePrefix("tt").toIntOrNull() ?: 0}")
            else -> { params.append("&query=${enc(q.title)}"); q.year?.let { if (!q.isShow) params.append("&year=$it") } }
        }
        if (q.isShow) { q.season?.let { params.append("&season_number=$it") }; q.episode?.let { params.append("&episode_number=$it") } }
        params.append("&type=${if (q.isShow) "episode" else "movie"}")
        val r = Http.json.parseToJsonElement(Http.get("$osBase/subtitles?$params", osHeaders())).jsonObject
        var list = parseOs(r)
        if (list.isEmpty() && (q.tmdbId != null || q.imdbId != null)) {
            // fall back to title query
            val p2 = StringBuilder("languages=$langs&query=${enc(q.title)}")
            if (q.isShow) { q.season?.let { p2.append("&season_number=$it") }; q.episode?.let { p2.append("&episode_number=$it") } } else q.year?.let { p2.append("&year=$it") }
            list = parseOs(Http.json.parseToJsonElement(Http.get("$osBase/subtitles?$p2", osHeaders())).jsonObject)
        }
        return list
    }

    private fun parseOs(r: kotlinx.serialization.json.JsonObject): List<OnlineSub> =
        r.arr("data")?.mapNotNull { d ->
            val a = d.jsonObject.obj("attributes") ?: return@mapNotNull null
            val file = a.arr("files")?.firstOrNull()?.jsonObject ?: return@mapNotNull null
            OnlineSub(
                provider = "OpenSubtitles",
                id = file.int("file_id")?.toString() ?: return@mapNotNull null,
                release = a.str("release") ?: file.str("file_name") ?: "",
                language = a.str("language") ?: "",
                downloads = a.int("download_count") ?: 0,
                hashMatch = (a["moviehash_match"] as? JsonPrimitive)?.booleanOrNull == true,
                hearingImpaired = (a["hearing_impaired"] as? JsonPrimitive)?.booleanOrNull == true,
                machine = (a["machine_translated"] as? JsonPrimitive)?.booleanOrNull == true || (a["ai_translated"] as? JsonPrimitive)?.booleanOrNull == true,
                uploader = a.obj("uploader")?.str("name") ?: "",
            )
        } ?: emptyList()

    private fun osLang(l: String) = when (l) { "pt" -> "pt-pt"; "zh" -> "zh-cn"; else -> l }

    private suspend fun downloadOs(sub: OnlineSub): Pair<String, ByteArray> {
        try { osLogin() } catch (e: Exception) { Log.w("Subs", "login failed", e) }
        val body = buildJsonObject { put("file_id", sub.id.toInt()); put("sub_format", "srt") }.toString()
        val r = Http.json.parseToJsonElement(Http.postJson("$osDlBase/download", body, osHeaders(true))).jsonObject
        val link = r.str("link") ?: throw IllegalStateException(r.str("message") ?: "تعذر التحميل")
        val name = r.str("file_name") ?: "${sub.release}.srt"
        return name to Http.getBytes(link)
    }

    // ---------------- SubDL ----------------
    private suspend fun searchSubdl(q: Query, languages: List<String>): List<OnlineSub> {
        val langs = languages.joinToString(",") { it.uppercase() }
        val p = StringBuilder("api_key=${prefs.subdlKey.trim()}&languages=$langs&subs_per_page=30&type=${if (q.isShow) "tv" else "movie"}")
        when {
            q.tmdbId != null -> p.append("&tmdb_id=${q.tmdbId}")
            q.imdbId != null -> p.append("&imdb_id=${q.imdbId}")
            else -> { p.append("&film_name=${enc(q.title)}"); q.year?.let { p.append("&year=$it") } }
        }
        if (q.isShow) { q.season?.let { p.append("&season_number=$it") }; q.episode?.let { p.append("&episode_number=$it") } }
        val r = Http.json.parseToJsonElement(Http.get("https://api.subdl.com/api/v1/subtitles?$p")).jsonObject
        return r.arr("subtitles")?.mapNotNull { e ->
            val o = e.jsonObject
            val url = o.str("url") ?: return@mapNotNull null
            OnlineSub(
                provider = "SubDL", id = url,
                release = o.str("release_name") ?: o.str("name") ?: "",
                language = (o.str("lang") ?: o.str("language") ?: "").let { langCode(it) },
                hearingImpaired = (o["hi"] as? JsonPrimitive)?.booleanOrNull == true,
                uploader = o.str("author") ?: "",
            )
        } ?: emptyList()
    }

    private fun langCode(s: String) = when (s.lowercase()) {
        "arabic", "ar" -> "ar"; "english", "en" -> "en"; "french", "fr" -> "fr"; "turkish", "tr" -> "tr"; else -> s.lowercase().take(2)
    }

    private suspend fun downloadSubdl(sub: OnlineSub, q: Query?): Pair<String, ByteArray> {
        val url = if (sub.id.startsWith("http")) sub.id else "https://dl.subdl.com" + (if (sub.id.startsWith("/")) sub.id else "/${sub.id}")
        val bytes = Http.getBytes(url)
        return pickFromArchive(bytes, q) ?: ("${sub.release}.srt" to bytes)
    }

    /** Pick the right subtitle out of a zip (matching episode number when it's a season pack). */
    private fun pickFromArchive(bytes: ByteArray, q: Query?): Pair<String, ByteArray>? {
        if (bytes.size < 4 || bytes[0] != 'P'.code.toByte() || bytes[1] != 'K'.code.toByte()) return null
        val entries = ArrayList<Pair<String, ByteArray>>()
        ZipInputStream(ByteArrayInputStream(bytes)).use { z ->
            var e = z.nextEntry
            while (e != null) {
                if (!e.isDirectory && FilenameParser.isSubtitle(e.name)) entries += e.name.substringAfterLast('/') to z.readBytes()
                e = z.nextEntry
            }
        }
        if (entries.isEmpty()) return null
        if (q?.episode != null && entries.size > 1) {
            entries.firstOrNull { val p = FilenameParser.parse(it.first); p.episode == q.episode && (q.season == null || p.season == null || p.season == q.season) }?.let { return it }
        }
        return entries.maxByOrNull { if (it.first.endsWith(".srt", true)) it.second.size + 1_000_000 else it.second.size }
    }

    /** Download and store a subtitle locally. Returns the saved file. */
    suspend fun download(sub: OnlineSub, videoId: String, q: Query?): File = withContext(Dispatchers.IO) {
        var (name, bytes) = if (sub.provider == "OpenSubtitles") downloadOs(sub) else downloadSubdl(sub, q)
        if (bytes.size > 2 && bytes[0] == 0x1f.toByte() && bytes[1] == 0x8b.toByte()) bytes = GZIPInputStream(ByteArrayInputStream(bytes)).readBytes()
        pickFromArchive(bytes, q)?.let { name = it.first; bytes = it.second }
        val dir = File(context.filesDir, "subs/$videoId").apply { mkdirs() }
        val safe = name.replace(Regex("""[\\/:*?"<>|]"""), "_").let { if (FilenameParser.isSubtitle(it)) it else "$it.srt" }
        val out = File(dir, "${sub.language}_${safe}")
        out.writeBytes(bytes)
        out
    }

    companion object {
        /** OpenSubtitles movie hash: size + 64-bit sums of the first and last 64 KiB. */
        fun movieHash(context: Context, uri: String): String? = try {
            val chunk = 65536
            val readers: Pair<Long, (Long, ByteArray) -> Unit> = when {
                uri.startsWith("file://") || uri.startsWith("/") -> {
                    val raf = RandomAccessFile(uri.removePrefix("file://"), "r")
                    raf.length() to { pos: Long, buf: ByteArray -> raf.seek(pos); raf.readFully(buf) }
                }
                uri.startsWith("smb://") -> {
                    val ds = SmbManager.SmbMediaDataSource(uri)
                    ds.size to { pos: Long, buf: ByteArray ->
                        var off = 0
                        while (off < buf.size) { val n = ds.readAt(pos + off, buf, off, buf.size - off); if (n <= 0) break; off += n }
                    }
                }
                uri.startsWith("content://") -> {
                    val pfd = context.contentResolver.openFileDescriptor(Uri.parse(uri), "r")!!
                    val ch = java.io.FileInputStream(pfd.fileDescriptor).channel
                    ch.size() to { pos: Long, buf: ByteArray -> ch.position(pos); ch.read(ByteBuffer.wrap(buf)); Unit }
                }
                else -> null
            } ?: return null
            val (size, read) = readers
            if (size < chunk * 2) null else {
                var h = size
                val buf = ByteArray(chunk)
                for (pos in listOf(0L, size - chunk)) {
                    read(pos, buf)
                    val lb = ByteBuffer.wrap(buf).order(ByteOrder.LITTLE_ENDIAN).asLongBuffer()
                    while (lb.hasRemaining()) h += lb.get()
                }
                "%016x".format(h)
            }
        } catch (e: Exception) { Log.w("Subs", "hash", e); null }

        /** Read a subtitle from any supported location. */
        fun readBytes(context: Context, uri: String): ByteArray = when {
            uri.startsWith("file://") -> File(uri.removePrefix("file://")).readBytes()
            uri.startsWith("/") -> File(uri).readBytes()
            uri.startsWith("smb://") -> SmbManager.readBytes(uri)
            uri.startsWith("content://") -> context.contentResolver.openInputStream(Uri.parse(uri))!!.use { it.readBytes() }
            else -> kotlinx.coroutines.runBlocking { Http.getBytes(uri) }
        }
    }
}
