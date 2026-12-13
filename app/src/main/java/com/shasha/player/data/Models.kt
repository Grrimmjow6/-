package com.shasha.player.data

import kotlinx.serialization.Serializable

@Serializable
data class ParsedName(
    val title: String = "",
    val year: Int? = null,
    val season: Int? = null,
    val episode: Int? = null,
    val episodeEnd: Int? = null,
    val absoluteEpisode: Int? = null,
    val isAnime: Boolean = false,
    val isShow: Boolean = false,
    val resolution: String? = null,
    val source: String? = null,
    val codec: String? = null,
    val hdr: String? = null,
    val group: String? = null,
)

@Serializable
data class VideoFile(
    val id: String,
    val uri: String,
    val name: String,
    val size: Long = 0,
    val folder: String = "",
    val addedAt: Long = 0,
    val parsed: ParsedName = ParsedName(),
    val metaKey: String? = null,       // tmdb:movie:1 | tmdb:tv:2 | anilist:3 | tvmaze:4 | local:show:<title>
    val manual: Boolean = false,       // user identified it manually
    val season: Int? = null,           // resolved season/episode (after absolute-numbering mapping)
    val episode: Int? = null,
)

@Serializable
data class CastMember(val name: String, val role: String = "", val photo: String? = null)

@Serializable
data class EpisodeMeta(
    val season: Int,
    val episode: Int,
    val name: String = "",
    val overview: String = "",
    val still: String? = null,
    val airDate: String? = null,
    val runtime: Int? = null,
    val rating: Double? = null,
)

@Serializable
data class SeasonMeta(val number: Int, val name: String = "", val poster: String? = null, val episodeCount: Int = 0)

@Serializable
data class Meta(
    val key: String,
    val isShow: Boolean = false,
    val title: String = "",
    val originalTitle: String = "",
    val year: Int? = null,
    val overview: String = "",
    val tagline: String = "",
    val poster: String? = null,
    val backdrop: String? = null,
    val rating: Double? = null,
    val voteCount: Int? = null,
    val genres: List<String> = emptyList(),
    val runtime: Int? = null,
    val certification: String? = null,
    val status: String? = null,
    val studios: List<String> = emptyList(),
    val directors: List<String> = emptyList(),
    val cast: List<CastMember> = emptyList(),
    val imdbId: String? = null,
    val tmdbId: Int? = null,
    val anilistId: Int? = null,
    val isAnime: Boolean = false,
    val seasons: List<SeasonMeta> = emptyList(),
    val episodes: List<EpisodeMeta> = emptyList(),
    val source: String = "",
    val fetchedAt: Long = 0,
)

@Serializable
data class WatchState(
    val positionMs: Long = 0,
    val durationMs: Long = 0,
    val updatedAt: Long = 0,
    val finished: Boolean = false,
) {
    val progress: Float get() = if (durationMs > 0) (positionMs.toFloat() / durationMs).coerceIn(0f, 1f) else 0f
}

/** Per-file remembered player state (subtitle choice, sync, tracks). */
@Serializable
data class FileSettings(
    val subtitlePath: String? = null,
    val secondarySubtitlePath: String? = null,
    val subDelayMs: Long = 0,
    val subRatio: Double = 1.0,
    val audioTrackKey: String? = null,
    val embeddedSubKey: String? = null,
    val speed: Float = 1f,
    val zoomMode: Int = 0,
    val externalAudio: String? = null,   // audio file / other video / URL used as the sound track
    val audioDelayMs: Long = 0,          // + = sound later than picture
)

@Serializable
data class SmbServer(
    val id: String,
    val name: String,
    val host: String,
    val share: String = "",
    val path: String = "",
    val user: String = "",
    val pass: String = "",
    val domain: String = "",
) {
    fun rootUrl(): String {
        val sb = StringBuilder("smb://").append(host).append('/')
        if (share.isNotBlank()) sb.append(share.trim('/')).append('/')
        if (path.isNotBlank()) sb.append(path.trim('/')).append('/')
        return sb.toString()
    }
}

@Serializable
data class LibraryDb(
    val files: List<VideoFile> = emptyList(),
    val metas: Map<String, Meta> = emptyMap(),
    val watch: Map<String, WatchState> = emptyMap(),
    val fileSettings: Map<String, FileSettings> = emptyMap(),
    val smbServers: List<SmbServer> = emptyList(),
    val extraFolders: List<String> = emptyList(),
    val hiddenFolders: List<String> = emptyList(),
    val favorites: Set<String> = emptySet(),
)

/** UI grouping: a movie or a show with its files. */
data class Title(
    val key: String,
    val meta: Meta?,
    val files: List<VideoFile>,
    val isShow: Boolean,
    val isAnime: Boolean,
    val displayTitle: String,
    val year: Int?,
    val lastActivity: Long,
    val addedAt: Long,
)
