package com.shasha.player.subs

/**
 * Fixes the most common problems with Arabic subtitles:
 *  - punctuation stored at the wrong end of the line (".مرحبا" instead of "مرحبا.")
 *  - lines that start with Latin letters / digits get a wrong LTR base direction
 *  - removal of hearing-impaired annotations when requested
 */
object ArabicText {
    private const val RLE = '\u202B'
    private const val RLM = '\u200F'
    private val leadPunct = Regex("""^([\s.,!?؟،؛:…]+)(.*[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF].*)$""")

    fun isArabic(s: String): Boolean {
        var ar = 0; var lat = 0
        for (c in s) { if (c in '\u0600'..'\u06FF' || c in '\uFB50'..'\uFEFF') ar++ else if (c.isLetter()) lat++ }
        return ar > 0 && ar >= lat
    }

    fun fixLine(line: String): String {
        if (!isArabic(line)) return line
        var l = line
        val m = leadPunct.find(l)
        if (m != null) {
            val p = m.groupValues[1].trim()
            if (p.isNotEmpty()) {
                // move punctuation to the logical end (= visual left in RTL)
                l = m.groupValues[2].trimEnd() + p.reversed()
            }
        }
        // Dialogue dash at the end ("مرحبا -") belongs at the start
        if (l.endsWith(" -") || l.endsWith("-") && !l.startsWith("-")) l = "- " + l.trimEnd('-', ' ')
        return RLM + l
    }

    private val hiRe = Regex("""\[[^\]]*\]|\([^)]*\)|♪[^♪]*♪|^[A-Z][A-Z ]+:\s*""")

    fun process(text: String, fixRtl: Boolean, removeHi: Boolean): String {
        var t = text
        if (removeHi) t = t.lines().map { it.replace(hiRe, "").trim() }.filter { it.isNotEmpty() && it != "-" }.joinToString("\n")
        if (fixRtl) t = t.lines().joinToString("\n") { fixLine(it) }
        return t
    }
}
