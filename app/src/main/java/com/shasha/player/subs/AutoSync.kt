package com.shasha.player.subs

import android.content.Context
import android.media.AudioFormat
import android.media.MediaCodec
import android.media.MediaCodecList
import android.media.MediaExtractor
import android.media.MediaFormat
import android.net.Uri
import android.os.Build
import android.util.Log
import com.shasha.player.data.SmbManager
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.withContext
import java.nio.ByteOrder
import kotlin.coroutines.coroutineContext
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.ln
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin
import kotlin.math.sqrt

/**
 * Automatic subtitle synchronisation (same idea as ffsubsync / alass):
 *  1. decode several audio windows spread over the film (MediaCodec, hardware accelerated)
 *  2. band-pass 300–3400 Hz (voice band), use centre channel for 5.1/7.1, build a 10 ms speech-activity signal
 *  3. build the subtitle on/off signal
 *  4. FFT cross-correlation -> best global offset; repeated for common frame-rate ratios
 *     (23.976 <-> 25 <-> 24 <-> 29.97) to also fix progressive drift.
 */
object AutoSync {
    private const val FRAME_MS = 10
    private const val TAG = "AutoSync"

    data class Result(val offsetMs: Long, val ratio: Double, val confidence: Double, val analyzedSec: Int) {
        val reliable get() = confidence >= 6.0
    }

    class SyncException(msg: String) : Exception(msg)

    private val RATIOS = doubleArrayOf(
        1.0, 23.976 / 25.0, 25.0 / 23.976, 24.0 / 25.0, 25.0 / 24.0, 23.976 / 24.0, 24.0 / 23.976,
        23.976 / 29.97, 29.97 / 23.976, 25.0 / 29.97, 29.97 / 25.0,
    )

    // ---------------------------------------------------------------- audio
    private class Biquad(b0: Double, b1: Double, b2: Double, a0: Double, a1: Double, a2: Double) {
        private val nb0 = b0 / a0; private val nb1 = b1 / a0; private val nb2 = b2 / a0
        private val na1 = a1 / a0; private val na2 = a2 / a0
        private var x1 = 0.0; private var x2 = 0.0; private var y1 = 0.0; private var y2 = 0.0
        fun reset() { x1 = 0.0; x2 = 0.0; y1 = 0.0; y2 = 0.0 }
        fun process(x: Double): Double {
            val y = nb0 * x + nb1 * x1 + nb2 * x2 - na1 * y1 - na2 * y2
            x2 = x1; x1 = x; y2 = y1; y1 = y
            return y
        }
        companion object {
            fun highPass(sr: Int, f: Double, q: Double = 0.707): Biquad {
                val w = 2 * PI * f / sr; val a = sin(w) / (2 * q); val c = cos(w)
                return Biquad((1 + c) / 2, -(1 + c), (1 + c) / 2, 1 + a, -2 * c, 1 - a)
            }
            fun lowPass(sr: Int, f: Double, q: Double = 0.707): Biquad {
                val w = 2 * PI * f / sr; val a = sin(w) / (2 * q); val c = cos(w)
                return Biquad((1 - c) / 2, 1 - c, (1 - c) / 2, 1 + a, -2 * c, 1 - a)
            }
        }
    }

    private fun openExtractor(context: Context, uri: String): MediaExtractor {
        val ex = MediaExtractor()
        when {
            uri.startsWith("file://") -> ex.setDataSource(uri.removePrefix("file://"))
            uri.startsWith("/") -> ex.setDataSource(uri)
            uri.startsWith("smb://") -> ex.setDataSource(SmbManager.SmbMediaDataSource(uri))
            uri.startsWith("content://") -> ex.setDataSource(context, Uri.parse(uri), null)
            else -> ex.setDataSource(uri, HashMap<String, String>())
        }
        return ex
    }

    /** Returns per-10ms speech score over the whole timeline (0 where not analysed). */
    private suspend fun speechSignal(
        context: Context, uri: String, durationHintMs: Long, accurate: Boolean,
        progress: (Float, String) -> Unit,
    ): Pair<FloatArray, Int> {
        val ex = openExtractor(context, uri)
        try {
            val codecs = MediaCodecList(MediaCodecList.REGULAR_CODECS)
            var track = -1; var codecName: String? = null; var fmt: MediaFormat? = null
            // prefer default / first audio tracks that this device can decode
            for (i in 0 until ex.trackCount) {
                val f = ex.getTrackFormat(i)
                val mime = f.getString(MediaFormat.KEY_MIME) ?: continue
                if (!mime.startsWith("audio/")) continue
                val name = try {
                    codecs.findDecoderForFormat(f)
                } catch (e: Exception) { null } ?: try { MediaCodec.createDecoderByType(mime).let { c -> val n = c.name; c.release(); n } } catch (e: Exception) { null }
                if (name != null) { track = i; codecName = name; fmt = f; break }
            }
            if (track < 0 || fmt == null) throw SyncException("لا يوجد مفكك صوت مناسب لتحليل هذا الملف (مثل DTS). جرّب المزامنة بملف ترجمة مرجعي أو يدوياً.")

            val durMs = when {
                durationHintMs > 0 -> durationHintMs
                fmt.containsKey(MediaFormat.KEY_DURATION) -> fmt.getLong(MediaFormat.KEY_DURATION) / 1000
                else -> 2 * 3600_000L
            }
            val frames = (durMs / FRAME_MS + 1).toInt()
            val energy = FloatArray(frames)
            val counts = IntArray(frames)

            // choose analysis windows
            val segCount = if (accurate) 9 else 5
            val segLen = if (accurate) 240_000L else 180_000L
            val segments = ArrayList<LongRange>()
            if (durMs <= segCount * segLen * 1.3) segments += 0L..durMs
            else for (i in 0 until segCount) {
                val center = durMs * (0.04 + 0.88 * i / (segCount - 1))
                val s = (center - segLen / 2).toLong().coerceAtLeast(0)
                segments += s..min(durMs, s + segLen)
            }
            val totalMs = segments.sumOf { it.last - it.first }.toDouble()

            ex.selectTrack(track)
            val codec = MediaCodec.createByCodecName(codecName!!)
            codec.configure(fmt, null, null, 0)
            codec.start()
            val info = MediaCodec.BufferInfo()
            var sr = fmt.getInteger(MediaFormat.KEY_SAMPLE_RATE)
            var ch = fmt.getInteger(MediaFormat.KEY_CHANNEL_COUNT)
            var floatPcm = false
            var doneMs = 0.0
            try {
                for ((si, seg) in segments.withIndex()) {
                    coroutineContext.ensureActive()
                    var hp = Biquad.highPass(sr, 300.0); var lp = Biquad.lowPass(sr, 3400.0)
                    ex.seekTo(seg.first * 1000, MediaExtractor.SEEK_TO_PREVIOUS_SYNC)
                    codec.flush()
                    var inputDone = false; var outputDone = false
                    var idle = 0
                    val endUs = seg.last * 1000
                    while (!outputDone && idle < 500) {
                        if (!inputDone) {
                            val ii = codec.dequeueInputBuffer(5000)
                            if (ii >= 0) {
                                val buf = codec.getInputBuffer(ii)!!
                                val n = ex.readSampleData(buf, 0)
                                val t = ex.sampleTime
                                if (n < 0 || t > endUs) {
                                    codec.queueInputBuffer(ii, 0, 0, 0, MediaCodec.BUFFER_FLAG_END_OF_STREAM); inputDone = true
                                } else {
                                    codec.queueInputBuffer(ii, 0, n, t, 0); ex.advance()
                                }
                            }
                        }
                        val oi = codec.dequeueOutputBuffer(info, 5000)
                        when {
                            oi >= 0 -> {
                                idle = 0
                                if (info.size > 0 && info.presentationTimeUs >= seg.first * 1000 - 500_000) {
                                    val ob = codec.getOutputBuffer(oi)!!
                                    ob.position(info.offset); ob.limit(info.offset + info.size)
                                    ob.order(ByteOrder.LITTLE_ENDIAN)
                                    val bytesPerSample = if (floatPcm) 4 else 2
                                    val samples = info.size / bytesPerSample / ch
                                    // which channel carries dialogue: centre for 5.1 / 7.1
                                    val useCh = if (ch >= 6) 2 else -1
                                    val baseMs = info.presentationTimeUs / 1000.0
                                    for (s in 0 until samples) {
                                        var x = 0.0
                                        if (useCh >= 0) {
                                            val p = (s * ch + useCh) * bytesPerSample
                                            x = if (floatPcm) ob.getFloat(info.offset + p).toDouble() else ob.getShort(info.offset + p) / 32768.0
                                        } else {
                                            for (c in 0 until ch) {
                                                val p = (s * ch + c) * bytesPerSample
                                                x += if (floatPcm) ob.getFloat(info.offset + p).toDouble() else ob.getShort(info.offset + p) / 32768.0
                                            }
                                            x /= ch
                                        }
                                        val y = lp.process(hp.process(x))
                                        val fi = ((baseMs + s * 1000.0 / sr) / FRAME_MS).toInt()
                                        if (fi in 0 until frames) { energy[fi] += (y * y).toFloat(); counts[fi]++ }
                                    }
                                    val segDone = (info.presentationTimeUs / 1000 - seg.first).coerceIn(0, seg.last - seg.first)
                                    progress(((doneMs + segDone) / totalMs).toFloat().coerceIn(0f, 1f), "تحليل الصوت… ${si + 1}/${segments.size}")
                                }
                                codec.releaseOutputBuffer(oi, false)
                                if (info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM != 0) outputDone = true
                            }
                            oi == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED -> {
                                val of = codec.outputFormat
                                sr = of.getInteger(MediaFormat.KEY_SAMPLE_RATE)
                                ch = of.getInteger(MediaFormat.KEY_CHANNEL_COUNT)
                                floatPcm = Build.VERSION.SDK_INT >= 24 && of.containsKey(MediaFormat.KEY_PCM_ENCODING) &&
                                    of.getInteger(MediaFormat.KEY_PCM_ENCODING) == AudioFormat.ENCODING_PCM_FLOAT
                                hp = Biquad.highPass(sr, 300.0); lp = Biquad.lowPass(sr, 3400.0)
                            }
                            else -> idle++
                        }
                    }
                    doneMs += seg.last - seg.first
                }
            } finally {
                try { codec.stop() } catch (_: Exception) {}
                codec.release()
            }

            // ---- energy -> normalised speech score per frame
            val logE = FloatArray(frames)
            var covered = 0
            for (i in 0 until frames) if (counts[i] > 0) { logE[i] = ln(energy[i] / counts[i] + 1e-10).toFloat(); covered++ }
            if (covered < 6000) throw SyncException("تعذر قراءة صوت كافٍ من الملف")
            val vals = FloatArray(covered); var k = 0
            for (i in 0 until frames) if (counts[i] > 0) vals[k++] = logE[i]
            vals.sort()
            val p20 = vals[(covered * 0.20).toInt()]; val p50 = vals[covered / 2]; val p95 = vals[(covered * 0.95).toInt()]
            val thr = p20 + (p95 - p20) * 0.45f
            val scale = max(0.5f, p95 - p50)
            val out = FloatArray(frames)
            var sum = 0.0
            for (i in 0 until frames) if (counts[i] > 0) {
                // soft speech probability around threshold
                val z = ((logE[i] - thr) / scale * 3f).coerceIn(-3f, 3f)
                out[i] = (1f / (1f + kotlin.math.exp(-z)))
                sum += out[i]
            }
            // smooth (median of 5 frames) and centre
            val sm = FloatArray(frames)
            val win = FloatArray(5)
            for (i in 0 until frames) if (counts[i] > 0) {
                var n = 0
                for (d in -2..2) { val j = i + d; if (j in 0 until frames && counts[j] > 0) win[n++] = out[j] }
                win.sort(0, n); sm[i] = win[n / 2]
            }
            val mean = (sum / covered).toFloat()
            for (i in 0 until frames) if (counts[i] > 0) sm[i] -= mean
            return sm to (totalMs / 1000).toInt()
        } finally {
            ex.release()
        }
    }

    // ---------------------------------------------------------------- correlation
    private fun subSignal(cues: List<SubCue>, frames: Int, ratio: Double, n: Int): DoubleArray {
        val s = DoubleArray(n)
        for (c in cues) {
            val a = ((c.start * ratio) / FRAME_MS).toInt().coerceIn(0, frames - 1)
            val b = ((c.end * ratio) / FRAME_MS).toInt().coerceIn(0, frames - 1)
            for (i in a until b) s[i] = 1.0
        }
        return s
    }

    private fun bestShift(vRe: DoubleArray, vIm: DoubleArray, s: DoubleArray, maxShift: Int): Triple<Int, Double, Double> {
        val n = s.size
        val sIm = DoubleArray(n)
        val sRe = s.copyOf()
        val norm = sqrt(s.sumOf { it * it }).coerceAtLeast(1.0)
        Fft.transform(sRe, sIm, false)
        // product v * conj(s)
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

    private fun align(v: DoubleArray, frames: Int, cues: List<SubCue>, maxShiftSec: Int, tryRatios: Boolean): Triple<Long, Double, Double> {
        val maxShift = maxShiftSec * 1000 / FRAME_MS
        var n = 1; while (n < frames + maxShift + 16) n = n shl 1
        val vRe = DoubleArray(n); System.arraycopy(v, 0, vRe, 0, min(v.size, n))
        val vIm = DoubleArray(n)
        Fft.transform(vRe, vIm, false)
        var bestRatio = 1.0; var bestShift = 0; var bestScore = Double.NEGATIVE_INFINITY; var bestZ = 0.0
        var baseScore = Double.NEGATIVE_INFINITY
        for (r in (if (tryRatios) RATIOS else doubleArrayOf(1.0))) {
            val s = subSignal(cues, frames, r, n)
            val (k, score, z) = bestShift(vRe, vIm, s, maxShift)
            Log.d(TAG, "ratio=$r shift=${k * FRAME_MS}ms score=$score z=$z")
            if (r == 1.0) baseScore = score
            val effective = if (r == 1.0) score else score / 1.08   // need a clear win to change speed
            if (effective > bestScore) { bestScore = effective; bestShift = k; bestRatio = r; bestZ = z }
        }
        return Triple(bestShift.toLong() * FRAME_MS, bestRatio, bestZ)
    }

    /** Align subtitles to the film's audio. */
    suspend fun syncToAudio(
        context: Context, uri: String, cues: List<SubCue>, durationMs: Long, accurate: Boolean,
        progress: (Float, String) -> Unit,
    ): Result = withContext(Dispatchers.Default) {
        if (cues.size < 10) throw SyncException("ملف الترجمة قصير جداً")
        val (speech, analyzed) = speechSignal(context, uri, durationMs, accurate, progress)
        progress(1f, "مطابقة الترجمة مع الحوار…")
        val v = DoubleArray(speech.size) { speech[it].toDouble() }
        val (off, ratio, z) = align(v, speech.size, cues, if (accurate) 300 else 180, true)
        Result(off, ratio, z, analyzed)
    }

    /** Align subtitles to another subtitle that is known to be in sync (e.g. an English one). */
    suspend fun syncToReference(reference: List<SubCue>, cues: List<SubCue>): Result = withContext(Dispatchers.Default) {
        val endMs = max(reference.maxOfOrNull { it.end } ?: 0, cues.maxOfOrNull { it.end } ?: 0) + 60_000
        val frames = (endMs / FRAME_MS).toInt()
        val ref = DoubleArray(frames)
        for (c in reference) for (i in (c.start / FRAME_MS).toInt() until min(frames, (c.end / FRAME_MS).toInt())) ref[i] = 1.0
        val mean = ref.average(); for (i in ref.indices) ref[i] -= mean
        val (off, ratio, z) = align(ref, frames, cues, 300, true)
        Result(off, ratio, z, (endMs / 1000).toInt())
    }

    fun apply(cues: List<SubCue>, offsetMs: Long, ratio: Double): List<SubCue> =
        if (offsetMs == 0L && ratio == 1.0) cues
        else cues.map { it.copy(start = (it.start * ratio).toLong() + offsetMs, end = (it.end * ratio).toLong() + offsetMs) }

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
            val wRe = cos(ang); val wIm = sin(ang)
            var i = 0
            while (i < n) {
                var curRe = 1.0; var curIm = 0.0
                val half = len / 2
                for (k in 0 until half) {
                    val aRe = re[i + k]; val aIm = im[i + k]
                    val bRe0 = re[i + k + half]; val bIm0 = im[i + k + half]
                    val bRe = bRe0 * curRe - bIm0 * curIm
                    val bIm = bRe0 * curIm + bIm0 * curRe
                    re[i + k] = aRe + bRe; im[i + k] = aIm + bIm
                    re[i + k + half] = aRe - bRe; im[i + k + half] = aIm - bIm
                    val nRe = curRe * wRe - curIm * wIm
                    curIm = curRe * wIm + curIm * wRe
                    curRe = nRe
                }
                i += len
            }
            len = len shl 1
        }
        if (inverse) for (i in 0 until n) { re[i] /= n; im[i] /= n }
    }
}
