package com.shasha.player.meta

import com.shasha.player.core.Http
import com.shasha.player.data.CastMember
import com.shasha.player.data.EpisodeMeta
import com.shasha.player.data.Meta
import com.shasha.player.data.SeasonMeta
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import java.net.URLEncoder

fun JsonObject.str(k: String): String? = (this[k] as? kotlinx.serialization.json.JsonPrimitive)?.contentOrNull?.takeIf { it.isNotBlank() && it != "null" }
fun JsonObject.int(k: String): Int? = (this[k] as? kotlinx.serialization.json.JsonPrimitive)?.intOrNull
fun JsonObject.dbl(k: String): Double? = (this[k] as? kotlinx.serialization.json.JsonPrimitive)?.doubleOrNull
fun JsonObject.obj(k: String): JsonObject? = this[k] as? JsonObject
fun JsonObject.arr(k: String): JsonArray? = this[k] as? JsonArray
fun enc(s: String): String = URLEncoder.encode(s, "UTF-8")

class Tmdb(private val key: String, private val lang: String) {
    private val base = "https://api.themoviedb.org/3"
    private val isBearer = key.length > 40
    private val language = if (lang == "ar") "ar-SA" else "en-US"

    private suspend fun call(path: String, params: String = "", language: String = this.language): JsonObject {
        val sep = if (params.isEmpty()) "" else "&$params"
        val url = if (isBearer) "$base$path?language=$language$sep" else "$base$path?api_key=$key&language=$language$sep"
        val headers = if (isBearer) mapOf("Authorization" to "Bearer $key") else emptyMap()
        return Http.json.parseToJsonElement(Http.get(url, headers)).jsonObject
    }

    data class Hit(val id: Int, val isShow: Boolean, val title: String, val year: Int?, val poster: String?, val overview: String, val popularity: Double, val originalLang: String?, val original: String = "")

    suspend fun search(query: String, year: Int?, isShow: Boolean?): List<Hit> {
        val out = ArrayList<Hit>()
        suspend fun run(show: Boolean, withYear: Boolean) {
            val yp = if (withYear && year != null) (if (show) "&first_air_date_year=$year" else "&year=$year") else ""
            val r = call(if (show) "/search/tv" else "/search/movie", "query=${enc(query)}$yp&include_adult=false")
            r.arr("results")?.forEach { e ->
                val o = e.jsonObject
                val date = o.str(if (show) "first_air_date" else "release_date")
                out += Hit(
                    o.int("id") ?: return@forEach, show,
                    o.str(if (show) "name" else "title") ?: "", date?.take(4)?.toIntOrNull(),
                    o.str("poster_path")?.let { img(it, "w342") }, o.str("overview") ?: "",
                    o.dbl("popularity") ?: 0.0, o.str("original_language"),
                    o.str(if (show) "original_name" else "original_title") ?: "",
                )
            }
        }
        val kinds = when (isShow) { true -> listOf(true); false -> listOf(false); null -> listOf(false, true) }
        for (k in kinds) {
            run(k, true)
            if (out.none { it.isShow == k } && year != null) run(k, false)
        }
        return out
    }

    /** TMDB id for an IMDb id (tt…): exact match, used to upgrade IMDb-only entries. */
    suspend fun findByImdb(imdbId: String): Pair<Int, Boolean>? {
        val r = call("/find/$imdbId", "external_source=imdb_id")
        r.arr("movie_results")?.firstOrNull()?.jsonObject?.int("id")?.let { return it to false }
        r.arr("tv_results")?.firstOrNull()?.jsonObject?.int("id")?.let { return it to true }
        return null
    }

    /** Throws with a readable message if the key does not work. */
    suspend fun test() { call("/configuration") }

    suspend fun details(id: Int, isShow: Boolean): Meta {
        val path = if (isShow) "/tv/$id" else "/movie/$id"
        val extra = if (isShow) "credits,external_ids,content_ratings" else "credits,external_ids,release_dates"
        var o = call(path, "append_to_response=$extra&include_image_language=${if (lang == "ar") "ar," else ""}en,null")
        var overview = o.str("overview") ?: ""
        var title = o.str(if (isShow) "name" else "title") ?: ""
        if (lang == "ar" && overview.isBlank()) {
            val en = call(path, "", "en-US")
            overview = en.str("overview") ?: ""
        }
        val origTitle = o.str(if (isShow) "original_name" else "original_title") ?: title
        val date = o.str(if (isShow) "first_air_date" else "release_date")
        val genres = o.arr("genres")?.mapNotNull { it.jsonObject.str("name") } ?: emptyList()
        val credits = o.obj("credits")
        val cast = credits?.arr("cast")?.take(15)?.map {
            val c = it.jsonObject
            CastMember(c.str("name") ?: "", c.str("character") ?: "", c.str("profile_path")?.let { p -> img(p, "w185") })
        } ?: emptyList()
        val directors = if (isShow) (o.arr("created_by")?.mapNotNull { it.jsonObject.str("name") } ?: emptyList())
        else credits?.arr("crew")?.filter { it.jsonObject.str("job") == "Director" }?.mapNotNull { it.jsonObject.str("name") } ?: emptyList()
        val runtime = if (isShow) o.arr("episode_run_time")?.firstOrNull()?.jsonPrimitive?.intOrNull else o.int("runtime")
        val studios = (o.arr(if (isShow) "networks" else "production_companies"))?.take(3)?.mapNotNull { it.jsonObject.str("name") } ?: emptyList()
        val imdb = o.obj("external_ids")?.str("imdb_id") ?: o.str("imdb_id")
        val cert = if (isShow) o.obj("content_ratings")?.arr("results")?.map { it.jsonObject }
            ?.let { l -> (l.firstOrNull { it.str("iso_3166_1") == "SA" } ?: l.firstOrNull { it.str("iso_3166_1") == "US" })?.str("rating") }
        else o.obj("release_dates")?.arr("results")?.map { it.jsonObject }?.firstOrNull { it.str("iso_3166_1") == "US" }
            ?.arr("release_dates")?.firstNotNullOfOrNull { it.jsonObject.str("certification") }
        val seasons = if (isShow) o.arr("seasons")?.map {
            val s = it.jsonObject
            SeasonMeta(s.int("season_number") ?: 0, s.str("name") ?: "", s.str("poster_path")?.let { p -> img(p, "w342") }, s.int("episode_count") ?: 0)
        } ?: emptyList() else emptyList()
        val origLang = o.str("original_language")
        val isAnime = origLang == "ja" && genres.any { it.contains("Animation") || it.contains("رسوم") }
        return Meta(
            key = "tmdb:${if (isShow) "tv" else "movie"}:$id",
            isShow = isShow,
            title = title.ifBlank { origTitle },
            originalTitle = origTitle,
            year = date?.take(4)?.toIntOrNull(),
            overview = overview,
            tagline = o.str("tagline") ?: "",
            poster = o.str("poster_path")?.let { img(it, "w500") },
            backdrop = o.str("backdrop_path")?.let { img(it, "w1280") },
            rating = o.dbl("vote_average"),
            voteCount = o.int("vote_count"),
            genres = genres,
            runtime = runtime,
            certification = cert,
            status = o.str("status"),
            studios = studios,
            directors = directors,
            cast = cast,
            imdbId = imdb,
            tmdbId = id,
            isAnime = isAnime,
            seasons = seasons,
            source = "TMDB",
            fetchedAt = System.currentTimeMillis(),
        )
    }

    suspend fun season(id: Int, season: Int): List<EpisodeMeta> {
        val o = call("/tv/$id/season/$season")
        val needEn = lang == "ar"
        val en = if (needEn) try { call("/tv/$id/season/$season", "", "en-US") } catch (e: Exception) { null } else null
        val enEps = en?.arr("episodes")?.associateBy({ it.jsonObject.int("episode_number") }, { it.jsonObject }) ?: emptyMap()
        return o.arr("episodes")?.map {
            val e = it.jsonObject
            val n = e.int("episode_number") ?: 0
            val enE = enEps[n]
            var name = e.str("name") ?: ""
            if (needEn && (name.isBlank() || name.matches(Regex("""^(الحلقة|Episode)\s*\d+$""")))) name = enE?.str("name") ?: name
            EpisodeMeta(
                season = season, episode = n, name = name,
                overview = e.str("overview") ?: enE?.str("overview") ?: "",
                still = e.str("still_path")?.let { p -> img(p, "w500") },
                airDate = e.str("air_date"), runtime = e.int("runtime"), rating = e.dbl("vote_average"),
            )
        } ?: emptyList()
    }

    companion object {
        fun img(path: String, size: String) = "https://image.tmdb.org/t/p/$size$path"
    }
}
