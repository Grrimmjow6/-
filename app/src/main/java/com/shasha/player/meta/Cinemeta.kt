package com.shasha.player.meta

import com.shasha.player.core.Http
import com.shasha.player.data.CastMember
import com.shasha.player.data.EpisodeMeta
import com.shasha.player.data.Meta
import com.shasha.player.data.SeasonMeta
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonObject

/**
 * Key-less movie & series metadata (IMDb based) from the public Cinemeta catalogue.
 * Used when no TMDB key is set or TMDB finds nothing. English only.
 */
object Cinemeta {
    private const val BASE = "https://v3-cinemeta.strem.io"

    data class Hit(val imdbId: String, val isShow: Boolean, val name: String, val year: Int?, val poster: String?)

    private fun pathEnc(s: String) = enc(s).replace("+", "%20")

    private fun JsonElement?.strings(): List<String> = when (this) {
        is JsonArray -> mapNotNull { (it as? JsonPrimitive)?.contentOrNull?.takeIf { s -> s.isNotBlank() } }
        is JsonPrimitive -> contentOrNull?.split(',')?.map { it.trim() }?.filter { it.isNotBlank() } ?: emptyList()
        else -> emptyList()
    }

    private fun yearOf(o: JsonObject): Int? =
        (o.str("year") ?: o.str("releaseInfo") ?: o.str("released"))?.let { Regex("""(19|20)\d{2}""").find(it)?.value?.toIntOrNull() }

    suspend fun search(query: String, isShow: Boolean?): List<Hit> {
        val types = when (isShow) { true -> listOf("series"); false -> listOf("movie"); null -> listOf("movie", "series") }
        val out = ArrayList<Hit>()
        for (t in types) {
            val r = try { Http.json.parseToJsonElement(Http.get("$BASE/catalog/$t/top/search=${pathEnc(query)}.json")).jsonObject } catch (e: Exception) { continue }
            r.arr("metas")?.forEach { e ->
                val o = e as? JsonObject ?: return@forEach
                val id = o.str("imdb_id") ?: o.str("id") ?: return@forEach
                if (!id.startsWith("tt")) return@forEach
                out += Hit(id, t == "series", o.str("name") ?: return@forEach, yearOf(o), o.str("poster"))
            }
        }
        return out
    }

    suspend fun details(imdbId: String, isShow: Boolean): Meta? {
        val t = if (isShow) "series" else "movie"
        val o = Http.json.parseToJsonElement(Http.get("$BASE/meta/$t/$imdbId.json")).jsonObject.obj("meta") ?: return null
        val episodes = if (isShow) o.arr("videos")?.mapNotNull { v ->
            val e = v as? JsonObject ?: return@mapNotNull null
            val s = e.int("season") ?: return@mapNotNull null
            val n = e.int("episode") ?: e.int("number") ?: return@mapNotNull null
            EpisodeMeta(
                season = s, episode = n, name = e.str("name") ?: e.str("title") ?: "",
                overview = e.str("overview") ?: e.str("description") ?: "",
                still = e.str("thumbnail"), airDate = (e.str("released") ?: e.str("firstAired"))?.take(10),
            )
        }?.sortedWith(compareBy({ it.season }, { it.episode })) ?: emptyList() else emptyList()
        val seasons = episodes.groupBy { it.season }.map { (s, l) -> SeasonMeta(s, if (s == 0) "حلقات خاصة" else "الموسم $s", null, l.size) }.sortedBy { it.number }
        val runtime = o.str("runtime")?.let { Regex("""\d+""").find(it)?.value?.toIntOrNull() }
        val name = o.str("name") ?: return null
        return Meta(
            key = "imdb:$t:$imdbId",
            isShow = isShow,
            title = name,
            originalTitle = name,
            year = yearOf(o),
            overview = o.str("description") ?: "",
            poster = o.str("poster")?.replace("/small/", "/medium/"),
            backdrop = o.str("background"),
            rating = o.str("imdbRating")?.toDoubleOrNull(),
            genres = (o["genres"] ?: o["genre"]).strings(),
            runtime = runtime,
            directors = o["director"].strings(),
            cast = o["cast"].strings().take(15).map { CastMember(it) },
            imdbId = imdbId,
            seasons = seasons,
            episodes = episodes,
            source = "IMDb",
            fetchedAt = System.currentTimeMillis(),
        )
    }
}
