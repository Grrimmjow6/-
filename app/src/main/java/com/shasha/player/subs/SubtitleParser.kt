package com.shasha.player.subs

import org.mozilla.universalchardet.UniversalDetector
import java.nio.ByteBuffer
import java.nio.charset.CharacterCodingException
import java.nio.charset.Charset
import java.nio.charset.CodingErrorAction

data class SubCue(val start: Long, val end: Long, val text: String, val top: Boolean = false)

class SubtitleTrack(val name: String, val cues: List<SubCue>, val path: String, val language: String? = null) {
    private val starts = LongArray(cues.size) { cues[it].start }
    private val maxDur = cues.maxOfOrNull { it.end - it.start } ?: 0L

    /** Cues visible at time [t] (already corrected for delay/ratio by caller). */
    fun at(t: Long): List<SubCue> {
        if (cues.isEmpty()) return emptyList()
        var lo = 0; var hi = starts.size - 1; var idx = -1
        while (lo <= hi) { val mid = (lo + hi) ushr 1; if (starts[mid] <= t) { idx = mid; lo = mid + 1 } else hi = mid - 1 }
        if (idx < 0) return emptyList()
        val out = ArrayList<SubCue>(2)
        var i = idx
        while (i >= 0 && t - starts[i] <= maxDur) {
            val c = cues[i]
            if (t < c.end) out.add(0, c)
            i--
            if (out.size >= 4) break
        }
        return out
    }

    fun indexNear(t: Long): Int {
        var lo = 0; var hi = starts.size - 1; var idx = 0
        while (lo <= hi) { val mid = (lo + hi) ushr 1; if (starts[mid] <= t) { idx = mid; lo = mid + 1 } else hi = mid - 1 }
        return idx
    }
}

object SubtitleParser {

    fun decode(bytes: ByteArray, forced: String = "auto"): String {
        if (forced != "auto") return String(bytes, Charset.forName(forced)).trimStart('\uFEFF')
        // BOMs
        if (bytes.size >= 3 && bytes[0] == 0xEF.toByte() && bytes[1] == 0xBB.toByte() && bytes[2] == 0xBF.toByte())
            return String(bytes, 3, bytes.size - 3, Charsets.UTF_8)
        if (bytes.size >= 2 && bytes[0] == 0xFF.toByte() && bytes[1] == 0xFE.toByte()) return String(bytes, 2, bytes.size - 2, Charsets.UTF_16LE)
        if (bytes.size >= 2 && bytes[0] == 0xFE.toByte() && bytes[1] == 0xFF.toByte()) return String(bytes, 2, bytes.size - 2, Charsets.UTF_16BE)
        // UTF-16 without BOM (lots of zero bytes)
        val zeros = bytes.take(2000).count { it == 0.toByte() }
        if (zeros > 200) {
            val evenZeros = bytes.take(2000).filterIndexed { i, b -> i % 2 == 1 && b == 0.toByte() }.size
            return String(bytes, if (evenZeros > zeros / 2) Charsets.UTF_16LE else Charsets.UTF_16BE)
        }
        // strict UTF-8
        try {
            val dec = Charsets.UTF_8.newDecoder().onMalformedInput(CodingErrorAction.REPORT).onUnmappableCharacter(CodingErrorAction.REPORT)
            return dec.decode(ByteBuffer.wrap(bytes)).toString()
        } catch (_: CharacterCodingException) { }
        // Arabic heuristic: Windows-1256 is by far the most common legacy Arabic encoding.
        val high = bytes.count { (it.toInt() and 0xFF) in 0xC1..0xFE }
        if (high > bytes.size / 20) {
            val w1256 = String(bytes, Charset.forName("windows-1256"))
            val arabicChars = w1256.count { it in '\u0600'..'\u06FF' }
            if (arabicChars > high / 2) return w1256
        }
        val det = UniversalDetector(null)
        det.handleData(bytes, 0, bytes.size)
        det.dataEnd()
        val cs = det.detectedCharset
        return try { String(bytes, Charset.forName(cs ?: "windows-1256")) } catch (e: Exception) { String(bytes, Charset.forName("windows-1256")) }
    }

    fun parse(name: String, bytes: ByteArray, encoding: String = "auto", fps: Double = 23.976): List<SubCue> {
        val text = decode(bytes, encoding).replace("\r\n", "\n").replace('\r', '\n')
        val ext = name.substringAfterLast('.', "").lowercase()
        val trimmed = text.trimStart()
        val cues = when {
            ext == "ass" || ext == "ssa" || trimmed.startsWith("[Script Info]") -> parseAss(text)
            ext == "vtt" || trimmed.startsWith("WEBVTT") -> parseSrtLike(text)
            ext == "smi" || ext == "sami" || trimmed.startsWith("<SAMI", true) -> parseSami(text)
            ext == "sub" && Regex("""^\{\d+\}\{\d+\}""").containsMatchIn(trimmed) -> parseMicroDvd(text, fps)
            ext == "ttml" || ext == "dfxp" || trimmed.startsWith("<?xml") -> parseTtml(text)
            ext == "sbv" -> parseSbv(text)
            else -> parseSrtLike(text)
        }
        return cues.filter { it.text.isNotBlank() && it.end > it.start }.sortedBy { it.start }
    }

    private val timeRe = Regex("""(?:(\d{1,2}):)?(\d{1,2}):(\d{1,2})[.,:](\d{1,3})""")

    private fun parseTime(s: String): Long? {
        val m = timeRe.find(s.trim()) ?: return null
        val h = m.groupValues[1].ifEmpty { "0" }.toLong()
        val mi = m.groupValues[2].toLong()
        val se = m.groupValues[3].toLong()
        val msStr = m.groupValues[4]
        val ms = when (msStr.length) { 1 -> msStr.toLong() * 100; 2 -> msStr.toLong() * 10; else -> msStr.toLong() }
        return ((h * 60 + mi) * 60 + se) * 1000 + ms
    }

    private val arrowRe = Regex("""^\s*([\d:.,]+)\s*-->\s*([\d:.,]+)""")

    private fun parseSrtLike(text: String): List<SubCue> {
        val out = ArrayList<SubCue>()
        val lines = text.split('\n')
        var i = 0
        while (i < lines.size) {
            val m = arrowRe.find(lines[i])
            if (m == null) { i++; continue }
            val s = parseTime(m.groupValues[1]); val e = parseTime(m.groupValues[2])
            val top = lines[i].contains("line:0") || lines[i].contains("line:1")
            i++
            val sb = StringBuilder()
            while (i < lines.size && lines[i].isNotBlank()) {
                if (arrowRe.containsMatchIn(lines[i])) break
                if (sb.isNotEmpty()) sb.append('\n')
                sb.append(lines[i]); i++
            }
            // drop trailing numeric index that belongs to next cue
            var t = sb.toString()
            if (s != null && e != null) {
                val anTop = t.contains("{\\an8}") || t.contains("{\\an7}") || t.contains("{\\an9}")
                t = cleanTags(t)
                out += SubCue(s, e, t, top || anTop)
            }
        }
        return out
    }

    private fun parseSbv(text: String): List<SubCue> {
        val out = ArrayList<SubCue>()
        val blocks = text.split(Regex("\n\\s*\n"))
        for (b in blocks) {
            val ls = b.trim().split('\n')
            if (ls.isEmpty()) continue
            val parts = ls[0].split(',')
            if (parts.size != 2) continue
            val s = parseTime(parts[0]) ?: continue; val e = parseTime(parts[1]) ?: continue
            out += SubCue(s, e, cleanTags(ls.drop(1).joinToString("\n")))
        }
        return out
    }

    private fun parseAss(text: String): List<SubCue> {
        val out = ArrayList<SubCue>()
        var format = listOf("layer", "start", "end", "style", "name", "marginl", "marginr", "marginv", "effect", "text")
        var inEvents = false
        val topStyles = HashSet<String>()
        var styleFormat: List<String> = emptyList()
        for (raw in text.split('\n')) {
            val line = raw.trim()
            if (line.startsWith("[")) { inEvents = line.equals("[Events]", true); continue }
            if (line.startsWith("Format:", true) && !inEvents) {
                styleFormat = line.substringAfter(':').split(',').map { it.trim().lowercase() }
                continue
            }
            if (line.startsWith("Style:", true)) {
                val v = line.substringAfter(':').split(',').map { it.trim() }
                val ai = styleFormat.indexOf("alignment")
                if (ai >= 0 && ai < v.size && v[ai] in setOf("7", "8", "9")) topStyles += v[0]
                continue
            }
            if (!inEvents) continue
            if (line.startsWith("Format:", true)) { format = line.substringAfter(':').split(',').map { it.trim().lowercase() }; continue }
            if (!line.startsWith("Dialogue:", true)) continue
            val body = line.substringAfter(':')
            val parts = body.split(',', limit = format.size)
            if (parts.size < format.size) continue
            val s = parseTime(parts[format.indexOf("start")]) ?: continue
            val e = parseTime(parts[format.indexOf("end")]) ?: continue
            val style = parts.getOrNull(format.indexOf("style"))?.trim() ?: ""
            var t = parts[format.indexOf("text")]
            // skip drawing commands / karaoke effects-only lines
            if (Regex("""\{[^}]*\\p[1-9]""").containsMatchIn(t)) continue
            val top = style in topStyles || Regex("""\\an[789]""").containsMatchIn(t) || Regex("""\\a(5|6|7)\b""").containsMatchIn(t)
            t = t.replace("\\N", "\n").replace("\\n", "\n").replace("\\h", " ")
            t = cleanTags(t)
            out += SubCue(s, e, t, top)
        }
        // merge identical simultaneous lines (some ASS files duplicate for outline layers)
        return out.distinctBy { Triple(it.start, it.end, it.text) }
    }

    private fun parseMicroDvd(text: String, fps: Double): List<SubCue> {
        val out = ArrayList<SubCue>()
        val re = Regex("""^\{(\d+)\}\{(\d+)\}(.*)$""")
        var rate = fps
        for (line in text.split('\n')) {
            val m = re.find(line.trim()) ?: continue
            val a = m.groupValues[1].toLong(); val b = m.groupValues[2].toLong()
            val t = m.groupValues[3]
            if (a == 1L && b == 1L && t.toDoubleOrNull() != null) { rate = t.toDouble(); continue }
            out += SubCue((a * 1000 / rate).toLong(), (b * 1000 / rate).toLong(), cleanTags(t.replace("|", "\n")))
        }
        return out
    }

    private fun parseSami(text: String): List<SubCue> {
        val re = Regex("""<SYNC\s+Start\s*=\s*"?(\d+)"?[^>]*>(.*?)(?=<SYNC|</BODY|$)""", setOf(RegexOption.IGNORE_CASE, RegexOption.DOT_MATCHES_ALL))
        val items = re.findAll(text).map { it.groupValues[1].toLong() to cleanTags(it.groupValues[2].replace(Regex("(?i)<br\\s*/?>"), "\n")) }.toList()
        val out = ArrayList<SubCue>()
        for (i in items.indices) {
            val (s, t) = items[i]
            if (t.isBlank() || t == "&nbsp;") continue
            val e = items.getOrNull(i + 1)?.first ?: (s + 4000)
            out += SubCue(s, e, t.replace("&nbsp;", " "))
        }
        return out
    }

    private fun parseTtml(text: String): List<SubCue> {
        val re = Regex("""<p[^>]*begin\s*=\s*"([^"]+)"[^>]*end\s*=\s*"([^"]+)"[^>]*>(.*?)</p>""", setOf(RegexOption.DOT_MATCHES_ALL))
        return re.findAll(text).mapNotNull { m ->
            val s = ttmlTime(m.groupValues[1]) ?: return@mapNotNull null
            val e = ttmlTime(m.groupValues[2]) ?: return@mapNotNull null
            SubCue(s, e, cleanTags(m.groupValues[3].replace(Regex("(?i)<br\\s*/?>"), "\n")))
        }.toList()
    }

    private fun ttmlTime(s: String): Long? {
        if (s.endsWith("t")) return s.dropLast(1).toLongOrNull()?.let { it / 10_000 }
        if (s.endsWith("s")) return s.dropLast(1).toDoubleOrNull()?.let { (it * 1000).toLong() }
        if (s.endsWith("ms")) return s.dropLast(2).toLongOrNull()
        return parseTime(s)
    }

    private val tagRe = Regex("""\{[^}]*\}|<[^>]+>""")
    fun cleanTags(t: String): String = t.replace(tagRe, "")
        .replace("&amp;", "&").replace("&lt;", "<").replace("&gt;", ">").replace("&quot;", "\"")
        .lines().map { it.trim() }.filter { it.isNotEmpty() }.joinToString("\n")
}
