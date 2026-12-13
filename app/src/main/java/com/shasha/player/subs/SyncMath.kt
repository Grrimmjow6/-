package com.shasha.player.subs

import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin
import kotlin.math.sqrt

/**
 * Pure signal-alignment maths used by [AutoSync] (no Android dependencies, unit-testable on the JVM).
 * Every signal is sampled at [FRAME_MS] ms per frame on the film's timeline.
 */
object SyncMath {
    const val FRAME_MS = 10

    val RATIOS = doubleArrayOf(
        1.0, 23.976 / 25.0, 25.0 / 23.976, 24.0 / 25.0, 25.0 / 24.0, 23.976 / 24.0, 24.0 / 23.976,
        23.976 / 29.97, 29.97 / 23.976, 25.0 / 29.97, 29.97 / 25.0,
    )

    /**
     * A piece of the subtitle timeline: cues whose (start × ratio) ≥ [fromMs] get [offsetMs].
     * [lo]..[hi] (same time base) is where the cut before this piece may lie.
     */
    data class Piece(val fromMs: Long, val offsetMs: Long, val lo: Long = 0, val hi: Long = 0)

    data class Plan(val ratio: Double, val pieces: List<Piece>, val z: Double, val localChecks: Int) {
        val offsetMs get() = pieces.first().offsetMs
        val isSplit get() = pieces.size > 1
    }

    // ------------------------------------------------------------------ global alignment
    fun subSignal(cues: List<SubCue>, frames: Int, ratio: Double, n: Int): DoubleArray {
        val s = DoubleArray(n)
        for (c in cues) {
            val a = ((c.start * ratio) / FRAME_MS).toInt().coerceIn(0, frames - 1)
            val b = ((c.end * ratio) / FRAME_MS).toInt().coerceIn(0, frames - 1)
            for (i in a until b) s[i] = 1.0
        }
        return s
    }

    /** r[k] = Σ v[i+k]·s[i]; returns best k, its score and how many σ it stands above the rest. */
    fun bestShift(vRe: DoubleArray, vIm: DoubleArray, s: DoubleArray, maxShift: Int): Triple<Int, Double, Double> {
        val n = s.size
        val sIm = DoubleArray(n)
        val sRe = s.copyOf()
        val norm = sqrt(s.sumOf { it * it }).coerceAtLeast(1.0)
        Fft.transform(sRe, sIm, false)
        for (i in 0 until n) {
            val re = vRe[i] * sRe[i] + vIm[i] * sIm[i]
            val im = vIm[i] * sRe[i] - vRe[i] * sIm[i]
            sRe[i] = re; sIm[i] = im
        }
        Fft.transform(sRe, sIm, true)
        var best = Double.NEGATIVE_INFINITY; var bestK = 0
        var sum = 0.0; var sum2 = 0.0; var cnt = 0
        for (k in -maxShift..maxShift) {
            val v = sRe[if (k >= 0) k else n + k] / norm
            sum += v; sum2 += v * v; cnt++
            if (v > best) { best = v; bestK = k }
        }
        val mean = sum / cnt
        val std = sqrt(max(1e-12, sum2 / cnt - mean * mean))
        return Triple(bestK, best, (best - mean) / std)
    }

    private fun fftSize(len: Int): Int { var n = 1; while (n < len) n = n shl 1; return n }

    /** Global offset + frame-rate ratio of [cues] against the speech signal [v]. */
    fun align(v: DoubleArray, frames: Int, cues: List<SubCue>, maxShiftSec: Int, tryRatios: Boolean): Triple<Long, Double, Double> {
        val maxShift = maxShiftSec * 1000 / FRAME_MS
        val n = fftSize(frames + maxShift + 16)
        val vRe = DoubleArray(n); System.arraycopy(v, 0, vRe, 0, min(v.size, n))
        val vIm = DoubleArray(n)
        Fft.transform(vRe, vIm, false)
        var bestRatio = 1.0; var bestShift = 0; var bestScore = Double.NEGATIVE_INFINITY; var bestZ = 0.0
        for (r in (if (tryRatios) RATIOS else doubleArrayOf(1.0))) {
            val s = subSignal(cues, frames, r, n)
            val (k, score, z) = bestShift(vRe, vIm, s, maxShift)
            val effective = if (r == 1.0) score else score / 1.08   // need a clear win to change speed
            if (effective > bestScore) { bestScore = effective; bestShift = k; bestRatio = r; bestZ = z }
        }
        return Triple(bestShift.toLong() * FRAME_MS, bestRatio, bestZ)
    }

    // ------------------------------------------------------------------ local refinement / split detection
    private data class Local(val seg: IntRange, val deltaMs: Long, val z: Double)

    private fun median(x: List<Long>): Long = x.sorted().let { it[it.size / 2] }
    private fun mad(x: List<Long>, m: Long): Long = median(x.map { abs(it - m) })

    /**
     * After the global fit, check every analysed window on its own (±[searchSec] s, 10 ms steps).
     *  - consistent windows → the global offset is refined to their median (sub-frame accurate)
     *  - two (or more) groups that disagree → the release has a cut / extra scene: split the subtitle
     *    at the largest dialogue gap between the groups and give each part its own offset.
     */
    fun refine(
        v: DoubleArray, segments: List<IntRange>, cues: List<SubCue>, ratio: Double, offsetMs: Long, z: Double,
        searchSec: Int = 25,
    ): Plan {
        val frames = v.size
        val prefix = DoubleArray(frames + 1)
        for (i in 0 until frames) prefix[i + 1] = prefix[i] + v[i]
        fun sumRange(a: Int, b: Int): Double { val x = a.coerceIn(0, frames); val y = b.coerceIn(0, frames); return if (y > x) prefix[y] - prefix[x] else 0.0 }

        val mapped = cues.map { c ->
            (((c.start * ratio) + offsetMs) / FRAME_MS).toInt() to (((c.end * ratio) + offsetMs) / FRAME_MS).toInt()
        }
        val maxD = searchSec * 1000 / FRAME_MS
        val locals = ArrayList<Local>()
        for (seg in segments) {
            // cues that stay inside the window for every tested shift
            val inSeg = mapped.filter { (a, b) -> a > seg.first + maxD && b < seg.last - maxD }
            if (inSeg.size < 6) continue
            val scores = DoubleArray(2 * maxD + 1)
            for (d in -maxD..maxD) {
                var s = 0.0
                for ((a, b) in inSeg) s += sumRange(a + d, b + d)
                scores[d + maxD] = s
            }
            var best = 0; for (i in scores.indices) if (scores[i] > scores[best]) best = i
            val mean = scores.average()
            val sd = sqrt(scores.sumOf { (it - mean) * (it - mean) } / scores.size).coerceAtLeast(1e-9)
            val lz = (scores[best] - mean) / sd
            // the main lobe: walk down from the peak until half its height above the mean
            val half = mean + (scores[best] - mean) * 0.5
            var l = best; while (l > 0 && scores[l - 1] > half) l--
            var r = best; while (r < scores.size - 1 && scores[r + 1] > half) r++
            var second = Double.NEGATIVE_INFINITY
            for (i in scores.indices) if ((i < l - 30 || i > r + 30) && scores[i] > second) second = scores[i]
            val distinct = second == Double.NEGATIVE_INFINITY || (scores[best] - mean) > 1.25 * (second - mean)
            if (lz >= 4.0 && distinct) locals += Local(seg, (best - maxD).toLong() * FRAME_MS, lz)
        }

        val single = listOf(Piece(0, offsetMs))
        if (locals.size < 2) return Plan(ratio, single, z, locals.size)

        // recursive two-way split of the windows (in time order)
        fun groups(list: List<Local>, depth: Int): List<List<Local>> {
            if (list.size < 4 || depth > 2) return listOf(list)
            var bestK = -1; var bestCost = Double.MAX_VALUE
            for (k in 2..list.size - 2) {
                val a = list.subList(0, k).map { it.deltaMs }; val b = list.subList(k, list.size).map { it.deltaMs }
                val cost = (mad(a, median(a)) * a.size + mad(b, median(b)) * b.size).toDouble()
                if (cost < bestCost) { bestCost = cost; bestK = k }
            }
            if (bestK < 0) return listOf(list)
            val a = list.subList(0, bestK); val b = list.subList(bestK, list.size)
            val ma = median(a.map { it.deltaMs }); val mb = median(b.map { it.deltaMs })
            val tight = mad(a.map { it.deltaMs }, ma) <= 200 && mad(b.map { it.deltaMs }, mb) <= 200
            return if (abs(ma - mb) >= 350 && tight) groups(a, depth + 1) + groups(b, depth + 1) else listOf(list)
        }
        val sorted = locals.sortedBy { it.seg.first }
        val gs = groups(sorted, 0)

        if (gs.size == 1) {
            val d = sorted.map { it.deltaMs }
            val m = median(d)
            return if (mad(d, m) <= 250) Plan(ratio, listOf(Piece(0, offsetMs + m)), z, locals.size)
            else Plan(ratio, single, z, locals.size)
        }

        val pieces = ArrayList<Piece>()
        pieces += Piece(0, offsetMs + median(gs[0].map { it.deltaMs }))
        for (gi in 1 until gs.size) {
            val off = offsetMs + median(gs[gi].map { it.deltaMs })
            if (off == pieces.last().offsetMs) continue
            // the cut lies somewhere between the last window of the previous group and the first of this one
            val lo = gs[gi - 1].last().seg.first.toLong() * FRAME_MS - pieces.last().offsetMs
            val hi = gs[gi].first().seg.last.toLong() * FRAME_MS - off
            pieces += Piece((lo + hi) / 2, off, min(lo, hi), max(lo, hi))
        }
        return placeCuts(v, cues, Plan(ratio, pieces, z, locals.size))
    }

    /**
     * Chooses each cut inside its [Piece.lo]..[Piece.hi] range: the gap between two cues where switching
     * from the previous offset to the next one fits the speech best. Without audio there (v = 0) it falls
     * back to the longest pause, the most likely place for a scene cut.
     */
    fun placeCuts(v: DoubleArray, cues: List<SubCue>, plan: Plan): Plan {
        if (!plan.isSplit) return plan
        val frames = v.size
        val prefix = DoubleArray(frames + 1)
        for (i in 0 until frames) prefix[i + 1] = prefix[i] + v[i]
        fun sumMs(a: Long, b: Long): Double {
            val x = (a / FRAME_MS).toInt().coerceIn(0, frames); val y = (b / FRAME_MS).toInt().coerceIn(0, frames)
            return if (y > x) prefix[y] - prefix[x] else 0.0
        }
        val sorted = cues.sortedBy { it.start }
        val st = sorted.map { (it.start * plan.ratio).toLong() }
        val en = sorted.map { (it.end * plan.ratio).toLong() }
        val out = ArrayList<Piece>(); out += plan.pieces.first()
        for (pi in 1 until plan.pieces.size) {
            val p = plan.pieces[pi]; val offA = out.last().offsetMs; val offB = p.offsetMs
            val idx = st.indices.filter { st[it] in p.lo..p.hi }
            if (idx.isEmpty()) { out += p; continue }
            // candidate cut before cue k (k = first cue of the new part)
            var bestK = idx.first(); var bestScore = Double.NEGATIVE_INFINITY; var bestGap = -1L
            val sA = idx.map { sumMs(st[it] + offA, en[it] + offA) }
            val sB = idx.map { sumMs(st[it] + offB, en[it] + offB) }
            val hasAudio = sA.any { it != 0.0 } || sB.any { it != 0.0 }
            for (j in 0..idx.size) {
                val score = sA.subList(0, j).sum() + sB.subList(j, idx.size).sum()
                val k = if (j < idx.size) idx[j] else (idx.last() + 1).coerceAtMost(st.size - 1)
                val gap = if (k > 0) st[k] - en[k - 1] else 0L
                val better = if (hasAudio) score > bestScore + 1e-9 || (abs(score - bestScore) < 1e-9 && gap > bestGap) else gap > bestGap
                if (better) { bestScore = score; bestGap = gap; bestK = k }
            }
            val cut = if (bestK > 0) (en[bestK - 1] + st[bestK]) / 2 else st[bestK]
            out += p.copy(fromMs = cut)
        }
        return plan.copy(pieces = out)
    }

    /** Film-time ranges (ms) worth decoding to place the cuts of a split plan precisely. */
    fun cutRegions(plan: Plan): List<LongRange> = plan.pieces.drop(1).filter { it.hi > it.lo }
        .map { (it.lo + it.offsetMs - 30_000)..(it.hi + it.offsetMs + 30_000) }

    fun apply(cues: List<SubCue>, plan: Plan): List<SubCue> = cues.map { c ->
        val s = c.start * plan.ratio
        val off = plan.pieces.lastOrNull { it.fromMs <= s }?.offsetMs ?: plan.pieces.first().offsetMs
        c.copy(start = s.toLong() + off, end = (c.end * plan.ratio).toLong() + off)
    }

    // ------------------------------------------------------------------ audio ↔ audio
    /**
     * Onset envelope from per-frame log energy: rises in loudness (hits, cuts, music accents) survive dubbing,
     * so two different-language versions of the same film line up on them.
     * [covered] marks frames that were actually decoded.
     */
    fun onsetEnvelope(logE: FloatArray, covered: BooleanArray): DoubleArray {
        val n = logE.size
        val sm = DoubleArray(n)
        for (i in 0 until n) if (covered[i]) {
            var s = 0.0; var c = 0
            for (d in -2..2) { val j = i + d; if (j in 0 until n && covered[j]) { s += logE[j]; c++ } }
            sm[i] = s / c
        }
        val on = DoubleArray(n)
        for (i in 4 until n) if (covered[i] && covered[i - 4]) on[i] = max(0.0, sm[i] - sm[i - 4])
        // remove slow trends (1 s mean) and normalise to unit variance over covered frames
        val w = 50
        val pre = DoubleArray(n + 1); for (i in 0 until n) pre[i + 1] = pre[i] + on[i]
        val out = DoubleArray(n)
        var sum2 = 0.0; var cnt = 0
        for (i in 0 until n) if (covered[i]) {
            val a = max(0, i - w); val b = min(n, i + w + 1)
            out[i] = on[i] - (pre[b] - pre[a]) / (b - a)
            sum2 += out[i] * out[i]; cnt++
        }
        val sd = sqrt(sum2 / max(1, cnt)).coerceAtLeast(1e-9)
        for (i in 0 until n) out[i] /= sd
        return out
    }

    data class AudioFit(val shiftMs: Long, val ratio: Double, val z: Double, val zAtUnitRatio: Double)

    /**
     * Finds k so that external audio at time τ matches the film's audio at τ + k
     * (i.e. the external track must be delayed by k ms). Also tests common PAL / NTSC speed ratios.
     */
    fun alignAudio(main: DoubleArray, ext: DoubleArray, maxShiftSec: Int, tryRatios: Boolean): AudioFit {
        val frames = max(main.size, ext.size)
        val maxShift = maxShiftSec * 1000 / FRAME_MS
        val n = fftSize(frames + maxShift + 16)
        val aRe = DoubleArray(n); System.arraycopy(main, 0, aRe, 0, main.size)
        val aIm = DoubleArray(n)
        Fft.transform(aRe, aIm, false)
        var best = AudioFit(0, 1.0, Double.NEGATIVE_INFINITY, 0.0)
        var bestScore = Double.NEGATIVE_INFINITY
        var unitZ = 0.0
        for (r in (if (tryRatios) RATIOS else doubleArrayOf(1.0))) {
            val b = DoubleArray(n)
            // external at its time τ plays at film time τ·r
            for (i in ext.indices) { val j = (i * r).toInt(); if (j < n) b[j] = ext[i] }
            val (k, score, z) = bestShift(aRe, aIm, b, maxShift)
            if (r == 1.0) unitZ = z
            val eff = if (r == 1.0) score else score / 1.1
            if (eff > bestScore) { bestScore = eff; best = AudioFit(k.toLong() * FRAME_MS, r, z, 0.0) }
        }
        return best.copy(zAtUnitRatio = unitZ)
    }

    // ------------------------------------------------------------------ SRT writer
    fun toSrt(cues: List<SubCue>): String = buildString {
        fun ts(ms: Long): String {
            val t = max(0L, ms)
            return "%02d:%02d:%02d,%03d".format(t / 3600000, t / 60000 % 60, t / 1000 % 60, t % 1000)
        }
        cues.filter { it.end > 0 }.forEachIndexed { i, c ->
            append(i + 1).append('\n')
            append(ts(c.start)).append(" --> ").append(ts(c.end)).append('\n')
            append(if (c.top) "{\\an8}" else "").append(c.text.trim()).append("\n\n")
        }
    }
}

/** Iterative radix-2 FFT. */
object Fft {
    fun transform(re: DoubleArray, im: DoubleArray, inverse: Boolean) {
        val n = re.size
        var j = 0
        for (i in 1 until n) {
            var bit = n shr 1
            while (j and bit != 0) { j = j xor bit; bit = bit shr 1 }
            j = j xor bit
            if (i < j) {
                var t = re[i]; re[i] = re[j]; re[j] = t
                t = im[i]; im[i] = im[j]; im[j] = t
            }
        }
        var len = 2
        while (len <= n) {
            val ang = 2 * PI / len * (if (inverse) 1 else -1)
            val wr = cos(ang); val wi = sin(ang)
            var i = 0
            while (i < n) {
                var cr = 1.0; var ci = 0.0
                for (k in 0 until len / 2) {
                    val ur = re[i + k]; val ui = im[i + k]
                    val vr = re[i + k + len / 2] * cr - im[i + k + len / 2] * ci
                    val vi = re[i + k + len / 2] * ci + im[i + k + len / 2] * cr
                    re[i + k] = ur + vr; im[i + k] = ui + vi
                    re[i + k + len / 2] = ur - vr; im[i + k + len / 2] = ui - vi
                    val nr = cr * wr - ci * wi
                    ci = cr * wi + ci * wr; cr = nr
                }
                i += len
            }
            len = len shl 1
        }
        if (inverse) for (i in 0 until n) { re[i] /= n; im[i] /= n }
    }
}
