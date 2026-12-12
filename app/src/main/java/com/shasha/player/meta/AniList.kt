package com.shasha.player.meta

import com.shasha.player.core.Http
import com.shasha.player.data.CastMember
import com.shasha.player.data.Meta
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonObject

/** AniList GraphQL – free, no API key. Used for anime. */
object AniList {
    private const val FIELDS = """
        id idMal format episodes duration seasonYear status averageScore popularity genres
        title { romaji english native }
        description(asHtml: false)
        coverImage { extraLarge large }
        bannerImage
        studios(isMain: true) { nodes { name } }
        characters(perPage: 12, sort: [ROLE, RELEVANCE]) { edges { role node { name { full } image { medium } } } }
    """

    data class Hit(val id: Int, val title: String, val english: String?, val romaji: String?, val year: Int?, val poster: String?, val format: String?, val episodes: Int?)

    private suspend fun gql(query: String, vars: JsonObject): JsonObject {
        val body = buildJsonObject { put("query", query); put("variables", vars) }.toString()
        val r = Http.postJson("https://graphql.anilist.co", body, mapOf("Accept" to "application/json"))
        return Http.json.parseToJsonElement(r).jsonObject
    }

    suspend fun search(q: String): List<Hit> {
        val query = "query(\$s:String){ Page(perPage:12){ media(search:\$s, type:ANIME, sort:SEARCH_MATCH){ id format episodes seasonYear title{romaji english native} coverImage{large} } } }"
        val r = gql(query, buildJsonObject { put("s", q) })
        return r.obj("data")?.obj("Page")?.arr("media")?.map { it.jsonObject }?.map { m ->
            val t = m.obj("title")
            Hit(m.int("id") ?: 0, t?.str("english") ?: t?.str("romaji") ?: "", t?.str("english"), t?.str("romaji"),
                m.int("seasonYear"), m.obj("coverImage")?.str("large"), m.str("format"), m.int("episodes"))
        } ?: emptyList()
    }

    suspend fun details(id: Int): Meta {
        val query = "query(\$id:Int){ Media(id:\$id, type:ANIME){ $FIELDS } }"
        val m = gql(query, buildJsonObject { put("id", id) }).obj("data")?.obj("Media") ?: error("not found")
        val t = m.obj("title")
        val title = t?.str("english") ?: t?.str("romaji") ?: ""
        val isMovie = m.str("format") == "MOVIE"
        val desc = (m.str("description") ?: "").replace(Regex("<[^>]+>"), "").replace("&quot;", "\"").trim()
        val cast = m.obj("characters")?.arr("edges")?.map { it.jsonObject }?.map { e ->
            val n = e.obj("node")
            CastMember(n?.obj("name")?.str("full") ?: "", if (e.str("role") == "MAIN") "شخصية رئيسية" else "", n?.obj("image")?.str("medium"))
        } ?: emptyList()
        return Meta(
            key = "anilist:$id",
            isShow = !isMovie,
            title = title,
            originalTitle = t?.str("native") ?: t?.str("romaji") ?: "",
            year = m.int("seasonYear"),
            overview = desc,
            poster = m.obj("coverImage")?.str("extraLarge") ?: m.obj("coverImage")?.str("large"),
            backdrop = m.str("bannerImage"),
            rating = m.int("averageScore")?.let { it / 10.0 },
            genres = m.arr("genres")?.mapNotNull { (it as? kotlinx.serialization.json.JsonPrimitive)?.content } ?: emptyList(),
            runtime = m.int("duration"),
            status = m.str("status"),
            studios = m.obj("studios")?.arr("nodes")?.mapNotNull { it.jsonObject.str("name") } ?: emptyList(),
            cast = cast,
            anilistId = id,
            isAnime = true,
            source = "AniList",
            fetchedAt = System.currentTimeMillis(),
        )
    }

    fun englishOrRomaji(meta: Meta) = meta.title
}

/** TVmaze – free, no API key. Fallback for TV shows when no TMDB key. */
object TvMaze {
    suspend fun find(q: String): Meta? {
        val r = try { Http.get("https://api.tvmaze.com/singlesearch/shows?q=${enc(q)}&embed[]=episodes&embed[]=cast") } catch (e: Exception) { return null }
        val o = Http.json.parseToJsonElement(r).jsonObject
        return parse(o)
    }

    suspend fun byId(id: Int): Meta? {
        val r = try { Http.get("https://api.tvmaze.com/shows/$id?embed[]=episodes&embed[]=cast") } catch (e: Exception) { return null }
        return parse(Http.json.parseToJsonElement(r).jsonObject)
    }

    private fun parse(o: JsonObject): Meta? {
        val id = o.int("id") ?: return null
        val emb = o.obj("_embedded")
        val eps = emb?.arr("episodes")?.map { it.jsonObject }?.map { e ->
            com.shasha.player.data.EpisodeMeta(
                e.int("season") ?: 1, e.int("number") ?: 0, e.str("name") ?: "",
                (e.str("summary") ?: "").replace(Regex("<[^>]+>"), ""), e.obj("image")?.str("original") ?: e.obj("image")?.str("medium"),
                e.str("airdate"), e.int("runtime"), e.obj("rating")?.dbl("average"),
            )
        } ?: emptyList()
        val cast = emb?.arr("cast")?.take(15)?.map { it.jsonObject }?.map { c ->
            CastMember(c.obj("person")?.str("name") ?: "", c.obj("character")?.str("name") ?: "", c.obj("person")?.obj("image")?.str("medium"))
        } ?: emptyList()
        val lang = o.str("language")
        val genres = o.arr("genres")?.mapNotNull { (it as? kotlinx.serialization.json.JsonPrimitive)?.content } ?: emptyList()
        return Meta(
            key = "tvmaze:$id", isShow = true, title = o.str("name") ?: "", originalTitle = o.str("name") ?: "",
            year = o.str("premiered")?.take(4)?.toIntOrNull(),
            overview = (o.str("summary") ?: "").replace(Regex("<[^>]+>"), ""),
            poster = o.obj("image")?.str("original") ?: o.obj("image")?.str("medium"),
            backdrop = eps.lastOrNull { it.still != null }?.still,
            rating = o.obj("rating")?.dbl("average"), genres = genres, runtime = o.int("averageRuntime"),
            status = o.str("status"), studios = listOfNotNull(o.obj("network")?.str("name") ?: o.obj("webChannel")?.str("name")),
            cast = cast, imdbId = o.obj("externals")?.str("imdb"), isAnime = lang == "Japanese" && "Anime" in genres,
            seasons = eps.groupBy { it.season }.map { (s, l) -> com.shasha.player.data.SeasonMeta(s, "الموسم $s", null, l.size) },
            episodes = eps, source = "TVmaze", fetchedAt = System.currentTimeMillis(),
        )
    }
}
