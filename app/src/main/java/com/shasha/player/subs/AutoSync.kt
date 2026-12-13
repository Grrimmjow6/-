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
import java.util.Locale
import kotlin.coroutines.coroutineContext
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.exp
import kotlin.math.ln
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin

/**
 * Automatic synchronisation (same idea as ffsubsync / alass):
 *  1. decode audio windows spread over the film (MediaCodec, hardware accelerated)
 *  2. subtitles: voice-band (300–3400 Hz) speech activity, normalised per window, centre channel for 5.1/7.1
 *     external audio: loudness-onset envelope (survives dubbing – music & effects are shared)
 *  3. FFT cross-correlation → global offset (+ frame-rate ratio), then per-window refinement which
 *     also detects cuts between releases and splits the subtitle into parts with their own offsets.
 */
object AutoSync {
    private const val FRAME_MS = SyncMath.FRAME_MS
    private const val TAG = "AutoSync"

    data class Result(val plan: SyncMath.Plan, val analyzedSec: Int) {
        val offsetMs get() = plan.offsetMs
        val ratio get() = plan.ratio
        val confidence get() = plan.z
        val reliable get() = plan.z >= 6.0 || plan.localChecks >= 3
    }

    data class AudioResult(val delayMs: Long, val z: Double, val speedMismatch: Double?)

    class SyncException(msg: String) : Exception(msg)

    // ---------------------------------------------------------------- audio decoding
    private class Biquad(b0: Double, b1: Double, b2: Double, a0: Double, a1: Double, a2: Double) {
        private val nb0 = b0 / a0; private val nb1 = b1 / a0; private val nb2 = b2 / a0
        private val na1 = a1 / a0; private val na2 = a2 / a0
        private var x1 = 0.0; private var x2 = 0.0; private var y1 = 0.0; private var y2 = 0.0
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
            uri.startsWith("file://") -> ex.setDataSource(Uri.decode(uri.removePrefix("file://")))
            uri.startsWith("/") -> ex.setDataSource(uri)
            uri.startsWith("smb://") -> ex.setDataSource(SmbManager.SmbMediaDataSource(uri))
            uri.startsWith("content://") -> ex.setDataSource(context, Uri.parse(uri), null)
            else -> ex.setDataSource(uri, HashMap<String, String>())
        }
        return ex
    }

    private fun sameLang(a: String?, b: String?): Boolean {
        if (a.isNullOrBlank() || b.isNullOrBlank()) return false
        fun iso3(x: String) = try { Locale.forLanguageTag(x).isO3Language.ifBlank { x } } catch (e: Exception) { x }
        return a.equals(b, true) || iso3(a).equals(iso3(b), true)
    }

    /** Duration (ms) of the first audio track, or 0. */
    fun durationOf(context: Context, uri: String): Long = try {
        val ex = openExtractor(context, uri)
        try {
            (0 until ex.trackCount).map { ex.getTrackFormat(it) }
                .firstOrNull { it.getString(MediaFormat.KEY_MIME)?.startsWith("audio/") == true && it.containsKey(MediaFormat.KEY_DURATION) }
                ?.getLong(MediaFormat.KEY_DURATION)?.div(1000) ?: 0L
        } finally { ex.release() }
    } catch (e: Exception) { 0L }

    private class Decoded(
        val frames: Int, val band: FloatArray, val full: FloatArray, val counts: IntArray,
        val segFrames: List<IntRange>, val analyzedSec: Int,
    )

    private suspend fun decode(
        context: Context, uri: String, durationHintMs: Long, preferLang: String?,
        segmentsFor: (Long) -> List<LongRange>, label: String, progress: (Float, String) -> Unit,
    ): Decoded {
        val ex = openExtractor(context, uri)
        try {
            val codecs = MediaCodecList(MediaCodecList.REGULAR_CODECS)
            data class Cand(val index: Int, val codec: String, val fmt: MediaFormat, val lang: String?)
            val cands = ArrayList<Cand>()
            for (i in 0 until ex.trackCount) {
                val f = ex.getTrackFormat(i)
                val mime = f.getString(MediaFormat.KEY_MIME) ?: continue
                if (!mime.startsWith("audio/")) continue
                val name = try { codecs.findDecoderForFormat(f) } catch (e: Exception) { null }
                    ?: try { MediaCodec.createDecoderByType(mime).let { c -> val n = c.name; c.release(); n } } catch (e: Exception) { null }
                if (name != null) cands += Cand(i, name, f, if (f.containsKey(MediaFormat.KEY_LANGUAGE)) f.getString(MediaFormat.KEY_LANGUAGE) else null)
            }
            val pick = cands.firstOrNull { sameLang(it.lang, preferLang) } ?: cands.firstOrNull()
                ?: throw SyncException("لا يوجد مفكك صوت مناسب لتحليل هذا الملف (مثل DTS). جرّب المزامنة بملف ترجمة مرجعي أو يدوياً.")
            val fmt = pick.fmt

            val durMs = when {
                durationHintMs > 0 -> durationHintMs
                fmt.containsKey(MediaFormat.KEY_DURATION) -> fmt.getLong(MediaFormat.KEY_DURATION) / 1000
                else -> 2 * 3600_000L
            }
            val frames = (durMs / FRAME_MS + 1).toInt()
            val band = FloatArray(frames); val full = FloatArray(frames); val counts = IntArray(frames)
            val segments = segmentsFor(durMs).map { it.first.coerceAtLeast(0)..min(durMs, it.last) }.filter { it.last > it.first }
            val totalMs = segments.sumOf { it.last - it.first }.toDouble().coerceAtLeast(1.0)

            ex.selectTrack(pick.index)
            val codec = MediaCodec.createByCodecName(pick.codec)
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
                                    ob.order(ByteOrder.LITTLE_ENDIAN)
                                    val bps = if (floatPcm) 4 else 2
                                    val samples = info.size / bps / ch
                                    val centre = if (ch >= 6) 2 else -1   // dialogue lives in the centre channel
                                    val baseMs = info.presentationTimeUs / 1000.0
                                    for (s in 0 until samples) {
                                        var mix = 0.0
                                        for (c in 0 until ch) {
                                            val p = info.offset + (s * ch + c) * bps
                                            mix += if (floatPcm) ob.getFloat(p).toDouble() else ob.getShort(p) / 32768.0
                                        }
                                        mix /= ch
                                        val voice = if (centre >= 0) {
                                            val p = info.offset + (s * ch + centre) * bps
                                            if (floatPcm) ob.getFloat(p).toDouble() else ob.getShort(p) / 32768.0
                                        } else mix
                                        val y = lp.process(hp.process(voice))
                                        val fi = ((baseMs + s * 1000.0 / sr) / FRAME_MS).toInt()
                                        if (fi in 0 until frames) { band[fi] += (y * y).toFloat(); full[fi] += (mix * mix).toFloat(); counts[fi]++ }
                                    }
                                    val segDone = (info.presentationTimeUs / 1000 - seg.first).coerceIn(0, seg.last - seg.first)
                                    progress(((doneMs + segDone) / totalMs).toFloat().coerceIn(0f, 1f), "$label ${si + 1}/${segments.size}")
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
            val segFrames = segments.map { (it.first / FRAME_MS).toInt().coerceIn(0, frames - 1)..(it.last / FRAME_MS).toInt().coerceIn(0, frames - 1) }
            return Decoded(frames, band, full, counts, segFrames, (totalMs / 1000).toInt())
        } finally {
            ex.release()
        }
    }

    private fun spread(durMs: Long, count: Int, len: Long, from: Double = 0.04, to: Double = 0.92): List<LongRange> {
        if (durMs <= count * len * 1.3) return listOf(0L..durMs)
        return (0 until count).map { i ->
            val center = durMs * (from + (to - from) * i / (count - 1))
            val s = (center - len / 2).toLong().coerceAtLeast(0)
            s..min(durMs, s + len)
        }
    }

    /** Soft speech probability per frame, normalised per analysed window, centred (0 where not analysed). */
    private fun speechFrom(d: Decoded): DoubleArray {
        val frames = d.frames
        val out = DoubleArray(frames)
        val covered = BooleanArray(frames) { d.counts[it] > 0 }
        if (covered.count { it } < 6000) throw SyncException("تعذر قراءة صوت كافٍ من الملف")
        val logB = FloatArray(frames); val ratio = FloatArray(frames)
        for (i in 0 until frames) if (covered[i]) {
            val b = d.band[i] / d.counts[i] + 1e-10f; val f = d.full[i] / d.counts[i] + 1e-10f
            logB[i] = ln(b); ratio[i] = ln(b / f)
        }
        for (seg in d.segFrames) {
            val idx = seg.filter { covered[it] }
            if (idx.size < 300) continue
            val vb = idx.map { logB[it] }.sorted(); val vr = idx.map { ratio[it] }.sorted()
            val p20 = vb[(vb.size * 0.2).toInt()]; val p50 = vb[vb.size / 2]; val p95 = vb[(vb.size * 0.95).toInt()]
            val thr = p20 + (p95 - p20) * 0.45f
            val scale = max(0.5f, p95 - p50)
            val r50 = vr[vr.size / 2]; val r90 = vr[(vr.size * 0.9).toInt()]
            val rScale = max(0.3f, r90 - r50)
            for (i in idx) {
                // loud in the voice band + voice band dominating the spectrum ⇒ speech (music is broadband)
                val z = ((logB[i] - thr) / scale * 3f + (ratio[i] - r50) / rScale * 0.8f).coerceIn(-4f, 4f)
                out[i] = 1.0 / (1.0 + exp(-z.toDouble()))
            }
        }
        // median of 5 frames
        val sm = DoubleArray(frames); val win = DoubleArray(5)
        var sum = 0.0; var cnt = 0
        for (i in 0 until frames) if (covered[i]) {
            var n = 0
            for (k in -2..2) { val j = i + k; if (j in 0 until frames && covered[j]) win[n++] = out[j] }
            win.sort(0, n); sm[i] = win[n / 2]; sum += sm[i]; cnt++
        }
        val mean = sum / max(1, cnt)
        for (i in 0 until frames) if (covered[i]) sm[i] -= mean
        return sm
    }

    // ---------------------------------------------------------------- subtitles ↔ audio
    /** Align subtitles to the film's audio. [preferLang] = language of the audio track being played. */
    suspend fun syncToAudio(
        context: Context, uri: String, cues: List<SubCue>, durationMs: Long, accurate: Boolean, preferLang: String?,
        progress: (Float, String) -> Unit,
    ): Result = withContext(Dispatchers.Default) {
        if (cues.size < 10) throw SyncException("ملف الترجمة قصير جداً")
        val d = decode(context, uri, durationMs, preferLang,
            { dur -> if (accurate) spread(dur, 12, 180_000L) else spread(dur, 6, 150_000L) }, "تحليل الصوت…", progress)
        val v = speechFrom(d)
        progress(1f, "مطابقة الترجمة مع الحوار…")
        val (off, ratio, z) = SyncMath.align(v, d.frames, cues, if (accurate) 300 else 180, true)
        Log.d(TAG, "global offset=$off ratio=$ratio z=$z")
        var plan = SyncMath.refine(v, d.segFrames, cues, ratio, off, z)
        if (plan.isSplit) {
            // the subtitle's release has a cut / extra scene: decode around it to find the exact spot
            try {
                val d2 = decode(context, uri, durationMs.takeIf { it > 0 } ?: (d.frames.toLong() * FRAME_MS), preferLang,
                    { SyncMath.cutRegions(plan) }, "تحديد موضع الاختلاف بين النسختين…", progress)
                val n = min(d.frames, d2.frames)
                val band = d.band.copyOf(); val full = d.full.copyOf(); val counts = d.counts.copyOf()
                for (i in 0 until n) if (d2.counts[i] > 0 && counts[i] == 0) { band[i] = d2.band[i]; full[i] = d2.full[i]; counts[i] = d2.counts[i] }
                val merged = Decoded(d.frames, band, full, counts, d.segFrames + d2.segFrames, d.analyzedSec + d2.analyzedSec)
                plan = SyncMath.placeCuts(speechFrom(merged), cues, plan)
            } catch (e: SyncException) { throw e } catch (e: kotlinx.coroutines.CancellationException) { throw e } catch (e: Exception) { Log.w(TAG, "cut refine", e) }
        }
        Log.d(TAG, "plan=$plan")
        Result(plan, d.analyzedSec)
    }

    /** Align subtitles to another subtitle that is known to be in sync (e.g. an English one). */
    suspend fun syncToReference(reference: List<SubCue>, cues: List<SubCue>): Result = withContext(Dispatchers.Default) {
        val endMs = max(reference.maxOfOrNull { it.end } ?: 0, cues.maxOfOrNull { it.end } ?: 0) + 60_000
        val frames = (endMs / FRAME_MS).toInt()
        val ref = DoubleArray(frames)
        for (c in reference) for (i in (c.start / FRAME_MS).toInt().coerceAtLeast(0) until min(frames, (c.end / FRAME_MS).toInt())) ref[i] = 1.0
        val mean = ref.average(); for (i in ref.indices) ref[i] -= mean
        val (off, ratio, z) = SyncMath.align(ref, frames, cues, 300, true)
        val segs = spread(endMs, 12, 300_000L).map { (it.first / FRAME_MS).toInt()..min(frames - 1, (it.last / FRAME_MS).toInt()) }
        Result(SyncMath.refine(ref, segs, cues, ratio, off, z), (endMs / 1000).toInt())
    }

    fun apply(cues: List<SubCue>, offsetMs: Long, ratio: Double): List<SubCue> =
        if (offsetMs == 0L && ratio == 1.0) cues
        else cues.map { it.copy(start = (it.start * ratio).toLong() + offsetMs, end = (it.end * ratio).toLong() + offsetMs) }

    // ---------------------------------------------------------------- external audio ↔ film audio
    /**
     * How much an external audio file (another release / dub of the same film) must be delayed to match the video.
     * Uses loudness onsets, which survive dubbing because music & effects are shared between language versions.
     */
    suspend fun syncExternalAudio(
        context: Context, mainUri: String, mainLang: String?, extUri: String, durationMs: Long,
        progress: (Float, String) -> Unit,
    ): AudioResult = withContext(Dispatchers.Default) {
        val maxShiftSec = 90
        val mainDur = durationMs.takeIf { it > 0 } ?: durationOf(context, mainUri)
        val extDur = durationOf(context, extUri)
        // different speed (PAL 25 fps vs 23.976 fps) shows up as a ~4 % length difference
        if (mainDur > 600_000 && extDur > 600_000) {
            val r = extDur.toDouble() / mainDur
            for (k in SyncMath.RATIOS) if (k != 1.0 && abs(r * k - 1.0) < 0.003 && abs(r - 1.0) > 0.01)
                return@withContext AudioResult(0, 0.0, k)
        }
        val windows = spread(mainDur, 6, 120_000L, 0.08, 0.86)
        val a = decode(context, mainUri, mainDur, mainLang, { windows }, "تحليل صوت الفيديو…") { p, m -> progress(p * 0.45f, m) }
        val b = decode(context, extUri, extDur.takeIf { it > 0 } ?: mainDur, null,
            { dur -> windows.map { (it.first - maxShiftSec * 1000L)..min(dur, it.last + maxShiftSec * 1000L) } },
            "تحليل الصوت الخارجي…") { p, m -> progress(0.45f + p * 0.5f, m) }
        progress(0.97f, "مطابقة المسارين…")
        fun env(d: Decoded): DoubleArray {
            val logF = FloatArray(d.frames); val cov = BooleanArray(d.frames)
            for (i in 0 until d.frames) if (d.counts[i] > 0) { cov[i] = true; logF[i] = ln(d.full[i] / d.counts[i] + 1e-10f) }
            if (cov.count { it } < 3000) throw SyncException("تعذر قراءة صوت كافٍ للمقارنة")
            return SyncMath.onsetEnvelope(logF, cov)
        }
        val fit = SyncMath.alignAudio(env(a), env(b), maxShiftSec, false)
        Log.d(TAG, "external audio fit=$fit")
        AudioResult(fit.shiftMs, fit.z, null)
    }
}
