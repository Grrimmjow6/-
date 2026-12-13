package com.shasha.player.data

/**
 * Lightweight "guessit" style release name parser.
 * Handles: Movie.Name.2019.1080p.BluRay.x264-GRP, Show.Name.S01E02.720p, Show 1x02,
 * [SubsPlease] Anime Title - 05 (1080p) [ABCD1234].mkv, Anime Title Episode 12, etc.
 */
object FilenameParser {
    val VIDEO_EXT = setOf(
        "mkv", "mp4", "m4v", "avi", "mov", "wmv", "flv", "webm", "ts", "m2ts", "mts", "mpg", "mpeg",
        "vob", "3gp", "3g2", "ogv", "divx", "xvid", "rm", "rmvb", "asf", "f4v", "hevc", "264", "265",
        "y4m", "dv", "mxf", "trp", "tp", "m2v", "mpe", "evo", "amv", "qt"
    )
    val SUB_EXT = setOf("srt", "ass", "ssa", "vtt", "sub", "smi", "sami", "txt", "ttml", "dfxp", "sbv")

    private val resRe = Regex("""(?i)\b(2160p|1080p|1080i|720p|576p|480p|360p|4k|uhd)\b""")
    private val srcRe = Regex("""(?i)\b(blu-?ray|bdrip|brrip|bdremux|remux|web-?dl|webrip|web|hdtv|dvdrip|dvd|hdrip|hdcam|cam|ts|amzn|nf|dsnp|hmax|atvp)\b""")
    private val codecRe = Regex("""(?i)\b(x264|x265|h\.?264|h\.?265|hevc|avc|av1|xvid|divx|vp9|10bit)\b""")
    private val hdrRe = Regex("""(?i)\b(hdr10\+?|hdr|dv|dovi|dolby\.?vision|hlg)\b""")
    private val sxeRe = Regex("""(?i)\bS(\d{1,2})[ ._-]?E(\d{1,4})(?:[ ._-]?-?E?(\d{1,4}))?\b""")
    private val xRe = Regex("""(?i)\b(\d{1,2})x(\d{2,3})\b""")
    private val seasonWordRe = Regex("""(?i)\b(?:season|الموسم)[ ._-]?(\d{1,2})\b""")
    private val epWordRe = Regex("""(?i)\b(?:episode|ep|e|الحلقة|حلقة)[ ._-]?(\d{1,4})\b""")
    private val animeDashEpRe = Regex("""\s-\s(\d{1,4})(?:v\d)?(?:\s|$|\[|\()""")
    private val yearRe = Regex("""(?<![0-9])(19[2-9]\d|20[0-4]\d)(?![0-9])""")
    private val bracketRe = Regex("""\[[^\]]*\]|\{[^}]*\}""")
    private val parenRe = Regex("""\(([^)]*)\)""")
    private val groupRe = Regex("""^\[([^\]]+)\]""")
    private val junkRe = Regex(
        """(?i)\b(proper|repack|extended|unrated|directors?\.?cut|remastered|imax|internal|limited|multi|dual|audio|subbed|dubbed|arabic|ara|eng|english|hindi|complete|hc|dts|ddp?5\.1|dd5\.1|aac(2\.0)?|ac3|atmos|truehd|5\.1|7\.1|2\.0|10bit|8bit|hevc|x265|x264|yify|yts|rarbg|psa|pahe|mkvcage|egybest|mycima|akwam|cimaclub|shahid)\b"""
    )

    // site watermarks: "www.site.com", "Site.net", "@channel", "[site.org]"
    private val domainRe = Regex("""(?i)(?:https?://)?www\.[a-z0-9-]+\.[a-z]{2,4}\b|\b[a-z0-9-]{3,}\.(?:com|net|org|xyz|ws|lol|vip|biz|mx|sx|cfd|shop|site|online)\b|@[\w.-]+""")
    private val siteRe = Regex("""(?i)\b(wecima|cima4u|arabseed|faselhd|fasel|egydead|movizland|tuktukcima|tuktuk|cimanow|shahid4u|egybest|mycima|akwam|cimaclub|topcinema|witanime|anime4up|animerco|movies4u|yts|yify|rarbg|ettv|eztv|torrentgalaxy|tgx|1337x|psarips|qxr|tigole)\b""")
    private val arJunk = setOf(
        "فيلم", "فلم", "افلام", "أفلام", "مسلسل", "مترجم", "مترجمة", "مدبلج", "مدبلجة", "اون", "أون", "لاين", "كامل", "كاملة",
        "بجودة", "جودة", "عالية", "حصريا", "حصرياً", "حصري", "نسخة", "مشاهدة", "تحميل", "ايجي", "إيجي", "بست", "سيما", "ماي",
        "اكوام", "أكوام", "شاهد", "فور", "يو", "اونلاين", "أونلاين", "برابط", "مباشر", "الاصلية", "الأصلية", "عربي", "HD", "اتش", "دي",
    )

    fun isVideo(name: String) = name.substringAfterLast('.', "").lowercase() in VIDEO_EXT
    fun isSubtitle(name: String) = name.substringAfterLast('.', "").lowercase() in SUB_EXT
    val AUDIO_EXT = setOf("mka", "mp3", "aac", "ac3", "eac3", "ec3", "m4a", "flac", "ogg", "oga", "opus", "wav", "mp2", "weba", "wma")
    fun isAudio(name: String) = name.substringAfterLast('.', "").lowercase() in AUDIO_EXT

    fun parse(fileName: String, folderName: String? = null): ParsedName {
        var base = fileName.substringBeforeLast('.')
        base = domainRe.replace(base, " ")
        base = siteRe.replace(base, " ")
        val group = groupRe.find(base)?.groupValues?.get(1)
        val looksAnime = group != null || Regex("""\[[0-9A-Fa-f]{8}\]""").containsMatchIn(base)

        val resolution = resRe.find(base)?.value?.lowercase()?.let { if (it == "4k" || it == "uhd") "2160p" else it }
        val source = srcRe.find(base)?.value
        val codec = codecRe.find(base)?.value
        val hdr = hdrRe.find(base)?.value?.uppercase()

        // strip bracket content for anime style names
        val noBrackets = bracketRe.replace(base, " ")

        var season: Int? = null
        var episode: Int? = null
        var episodeEnd: Int? = null
        var absolute: Int? = null
        var cutIndex = -1

        sxeRe.find(noBrackets)?.let {
            season = it.groupValues[1].toInt(); episode = it.groupValues[2].toInt()
            episodeEnd = it.groupValues[3].toIntOrNull(); cutIndex = it.range.first
        }
        if (episode == null) xRe.find(noBrackets)?.let {
            if (!(it.groupValues[1] == "1" && it.groupValues[2].length == 3 && it.value.contains("x264"))) {
                season = it.groupValues[1].toInt(); episode = it.groupValues[2].toInt(); cutIndex = it.range.first
            }
        }
        if (episode == null && looksAnime) animeDashEpRe.find(noBrackets)?.let {
            absolute = it.groupValues[1].toInt(); episode = absolute; cutIndex = it.range.first
        }
        if (episode == null) epWordRe.find(noBrackets)?.let {
            episode = it.groupValues[1].toInt(); cutIndex = it.range.first
            seasonWordRe.find(noBrackets)?.let { s -> season = s.groupValues[1].toInt(); cutIndex = minOf(cutIndex, s.range.first) }
            if (season == null) absolute = episode
        }
        if (episode == null && looksAnime) {
            // "[Group] Title 05 [1080p]"
            Regex("""\s(\d{2,4})(?:v\d)?\s*$""").find(noBrackets.trim() + " ")?.let {
                val n = it.groupValues[1].toInt()
                if (n !in 1900..2100) { absolute = n; episode = n; cutIndex = it.range.first }
            }
        }

        var titlePart = if (cutIndex > 0) noBrackets.substring(0, cutIndex) else noBrackets

        // year
        var year: Int? = null
        val yMatch = yearRe.findAll(titlePart).lastOrNull()
        if (yMatch != null && yMatch.range.first > 0) {
            year = yMatch.value.toInt()
            titlePart = titlePart.substring(0, yMatch.range.first)
        } else if (yMatch == null) {
            parenRe.find(base)?.groupValues?.get(1)?.let { inner -> yearRe.find(inner)?.let { year = it.value.toInt() } }
        }

        // cut at first technical token
        val techIdx = listOfNotNull(resRe.find(titlePart)?.range?.first, srcRe.find(titlePart)?.range?.first, codecRe.find(titlePart)?.range?.first)
            .filter { it > 0 }.minOrNull()
        if (techIdx != null) titlePart = titlePart.substring(0, techIdx)

        var title = titlePart.replace(parenRe, " ")
            .replace('.', ' ').replace('_', ' ')
            .replace(junkRe, " ")
            .replace(Regex("""\s+-\s*$"""), "")
            .replace(Regex("""\s+"""), " ")
            .trim(' ', '-', '.', '_', ',', '(', '[', '{')
        title = title.split(' ').filter { w -> w.isNotBlank() && w !in arJunk && w.trim('-', ':') !in arJunk }.joinToString(" ")
            .trim(' ', '-', ':', '|', '–')

        if (title.isBlank() && folderName != null) {
            val fp = parse(folderName + ".x")
            title = fp.title
            if (year == null) year = fp.year
        }
        if (season == null && episode != null && folderName != null) {
            seasonWordRe.find(folderName)?.let { season = it.groupValues[1].toInt() }
                ?: Regex("""(?i)\bS(\d{1,2})\b""").find(folderName)?.let { season = it.groupValues[1].toInt() }
        }

        return ParsedName(
            title = title,
            year = year,
            season = season,
            episode = episode,
            episodeEnd = episodeEnd,
            absoluteEpisode = absolute,
            isAnime = looksAnime,
            isShow = episode != null,
            resolution = resolution,
            source = source,
            codec = codec,
            hdr = hdr,
            group = group,
        )
    }

    fun normalize(title: String): String =
        title.lowercase().replace(Regex("""[^\p{L}\p{N}]+"""), " ").trim()
}
