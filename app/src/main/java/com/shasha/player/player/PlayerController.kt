@file:OptIn(androidx.media3.common.util.UnstableApi::class)

package com.shasha.player.player

import android.content.Context
import android.media.AudioManager
import android.media.audiofx.DynamicsProcessing
import android.media.audiofx.LoudnessEnhancer
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.util.Log
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableDoubleStateOf
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.media3.common.C
import androidx.media3.common.Effect
import androidx.media3.common.Format
import androidx.media3.common.MediaItem
import androidx.media3.common.MimeTypes
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.common.TrackSelectionOverride
import androidx.media3.common.Tracks
import androidx.media3.common.VideoSize
import androidx.media3.common.text.Cue
import androidx.media3.common.text.CueGroup
import androidx.media3.exoplayer.DecoderReuseEvaluation
import androidx.media3.exoplayer.DefaultLoadControl
import androidx.media3.exoplayer.DefaultRenderersFactory
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.Renderer
import androidx.media3.exoplayer.analytics.AnalyticsListener
import androidx.media3.exoplayer.audio.AudioRendererEventListener
import androidx.media3.exoplayer.audio.AudioSink
import androidx.media3.exoplayer.audio.ForwardingAudioSink
import androidx.media3.exoplayer.mediacodec.MediaCodecSelector
import androidx.media3.exoplayer.source.MergingMediaSource
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory
import androidx.media3.exoplayer.trackselection.DefaultTrackSelector
import androidx.media3.extractor.DefaultExtractorsFactory
import androidx.media3.extractor.ts.DefaultTsPayloadReaderFactory
import com.shasha.player.ShashaApp
import com.shasha.player.data.FilenameParser
import com.shasha.player.data.LibraryRepository
import com.shasha.player.data.Scanner
import com.shasha.player.data.VideoFile
import com.shasha.player.subs.ArabicText
import com.shasha.player.subs.AutoSync
import com.shasha.player.subs.BitmapCue
import com.shasha.player.subs.OnlineSub
import com.shasha.player.subs.OnlineSubtitles
import com.shasha.player.subs.SubCue
import com.shasha.player.subs.SubtitleParser
import com.shasha.player.subs.SubtitleTrack
import com.shasha.player.subs.SyncMath
import io.github.anilbeesetti.nextlib.media3ext.ffdecoder.NextRenderersFactory
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.File
import java.util.Locale

class PlayerController(private val context: Context, private val onVideoFormat: (Format) -> Unit) {
    val prefs = ShashaApp.prefs
    private val lib = ShashaApp.library
    val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main)

    lateinit var player: ExoPlayer
        private set
    private lateinit var trackSelector: DefaultTrackSelector
    var playerGen by mutableIntStateOf(0); private set
    private var effectsApplied by mutableStateOf(false)
    var upscaled4k by mutableStateOf(false); private set
    private var fpsWatch: Job? = null

    init {
        // 4K upscaling only helps on a 4K panel
        try {
            val dm = context.getSystemService(Context.DISPLAY_SERVICE) as android.hardware.display.DisplayManager
            val d = dm.getDisplay(android.view.Display.DEFAULT_DISPLAY)
            val modes = d?.supportedModes.orEmpty()
            val hgt = modes.maxOfOrNull { minOf(it.physicalWidth, it.physicalHeight) } ?: d?.mode?.let { minOf(it.physicalWidth, it.physicalHeight) }
            if (hgt != null && hgt > 0) VideoEnhance.displayHeight = hgt
        } catch (_: Exception) {}
    }
    private var fxKey = ""                         // enhancement config baked into the current player
    private val fxBlocked = HashSet<String>()      // files where enhancement failed on this device
    private lateinit var msf: DefaultMediaSourceFactory

    // ---------------- audio sync / external audio ----------------
    @Volatile private var audioDelayUs = 0L
    var audioDelayMs by mutableLongStateOf(0L); private set
    var externalAudio by mutableStateOf<String?>(null); private set
    private var externalSelectPending = false
    private var audioSessionId = C.AUDIO_SESSION_ID_UNSET
    private var loudness: LoudnessEnhancer? = null
    private var dynamics: DynamicsProcessing? = null

    // ---------------- now playing ----------------
    var current by mutableStateOf<VideoFile?>(null); private set
    var uri by mutableStateOf(""); private set
    var title by mutableStateOf(""); private set
    var subtitleLine by mutableStateOf(""); private set
    var playlist: List<VideoFile> = emptyList()
    val hasNext get() = nextFile() != null
    val hasPrev get() = playlist.indexOfFirst { it.id == current?.id } > 0
    val isEpisode get() = current?.let { (lib.meta(it.metaKey)?.isShow ?: it.parsed.isShow) } ?: false

    // ---------------- playback state ----------------
    var isPlaying by mutableStateOf(false); private set
    var isBuffering by mutableStateOf(true); private set
    var position by mutableLongStateOf(0L); private set
    var duration by mutableLongStateOf(0L); private set
    var buffered by mutableLongStateOf(0L); private set
    var tracks by mutableStateOf(Tracks.EMPTY); private set
    var videoFormat by mutableStateOf<Format?>(null); private set
    var audioFormat by mutableStateOf<Format?>(null); private set
    var videoSize by mutableStateOf(VideoSize.UNKNOWN); private set
    var videoDecoder by mutableStateOf(""); private set
    var audioDecoder by mutableStateOf(""); private set
    var droppedFrames by mutableIntStateOf(0); private set
    var error by mutableStateOf<String?>(null)
    var toast by mutableStateOf<String?>(null); private set
    var toastSeq by mutableIntStateOf(0); private set
    var speed by mutableFloatStateOf(1f); private set
    var zoomMode by mutableIntStateOf(0)
    var zoomScale by mutableFloatStateOf(1f)
    var sleepAtMs by mutableLongStateOf(0L)
    var sleepEndOfFile by mutableStateOf(false)
    var ended by mutableStateOf(false); private set

    // ---------------- subtitles ----------------
    private var rawPrimary: SubtitleTrack? = null
    private var rawSecondary: SubtitleTrack? = null
    private var shiftedPrimary: SubtitleTrack? = null
    var primaryName by mutableStateOf<String?>(null); private set
    var secondaryName by mutableStateOf<String?>(null); private set
    var delayMs by mutableLongStateOf(0L); private set
    var ratio by mutableDoubleStateOf(1.0); private set
    var visibleBottom by mutableStateOf<List<String>>(emptyList()); private set
    var visibleTop by mutableStateOf<List<String>>(emptyList()); private set
    var visibleSecondary by mutableStateOf<List<String>>(emptyList()); private set
    var visibleBitmaps by mutableStateOf<List<BitmapCue>>(emptyList()); private set
    private var embeddedCues: List<Cue> = emptyList()
    var embeddedSubsOn by mutableStateOf(false); private set

    // auto sync
    var syncProgress by mutableStateOf<Float?>(null); private set
    var syncStatus by mutableStateOf(""); private set
    private var syncJob: Job? = null

    // online search
    var onlineResults by mutableStateOf<List<OnlineSub>?>(null); private set
    var onlineLoading by mutableStateOf(false); private set
    var onlineError by mutableStateOf<String?>(null); private set
    private var autoFetchedFor: String? = null
    private var hashCache = HashMap<String, String?>()

    fun showToast(msg: String) { toast = msg; toastSeq++ }

    // =====================================================================
    /** Reports the audio clock shifted by the user's audio delay: positive = sound later than picture. */
    private class DelayAudioSink(sink: AudioSink, private val delayUs: () -> Long) : ForwardingAudioSink(sink) {
        override fun getCurrentPositionUs(sourceEnded: Boolean): Long {
            val p = super.getCurrentPositionUs(sourceEnded)
            return if (p == AudioSink.CURRENT_POSITION_NOT_SET) p else p + delayUs()
        }
    }

    private fun tunnelingAllowed() = prefs.tunneling && !effectsApplied && audioDelayMs == 0L && externalAudio == null

    private fun applyTunneling() {
        if (!::trackSelector.isInitialized) return
        val want = tunnelingAllowed()
        if (trackSelector.parameters.tunnelingEnabled != want)
            trackSelector.setParameters(trackSelector.buildUponParameters().setTunnelingEnabled(want))
    }

    fun build(fx: List<Effect> = emptyList(), key: String = "") {
        try { loudness?.release() } catch (_: Exception) {}
        try { dynamics?.release() } catch (_: Exception) {}
        loudness = null; dynamics = null
        val renderers = object : NextRenderersFactory(context) {
            override fun buildAudioRenderers(
                context: Context, extensionRendererMode: Int, mediaCodecSelector: MediaCodecSelector, enableDecoderFallback: Boolean,
                audioSink: AudioSink, eventHandler: Handler, eventListener: AudioRendererEventListener, out: java.util.ArrayList<Renderer>,
            ) {
                super.buildAudioRenderers(context, extensionRendererMode, mediaCodecSelector, enableDecoderFallback,
                    DelayAudioSink(audioSink) { audioDelayUs }, eventHandler, eventListener, out)
            }
        }
        renderers.setExtensionRendererMode(
                when (prefs.decoderMode) {
                    1 -> DefaultRenderersFactory.EXTENSION_RENDERER_MODE_PREFER
                    2 -> DefaultRenderersFactory.EXTENSION_RENDERER_MODE_OFF
                    else -> DefaultRenderersFactory.EXTENSION_RENDERER_MODE_ON
                }
            )
        renderers.setEnableDecoderFallback(true)
        effectsApplied = fx.isNotEmpty()
        upscaled4k = fx.any { it is VideoEnhance.UpscaleEffect }
        trackSelector = DefaultTrackSelector(context)
        trackSelector.setParameters(
            trackSelector.buildUponParameters()
                .setTunnelingEnabled(tunnelingAllowed())
                .setPreferredTextLanguages(prefs.subLang1, prefs.subLang2)
                .setSelectUndeterminedTextLanguage(false)
                .setPreferredAudioLanguage(prefs.audioLang.ifBlank { null })
                .setExceedRendererCapabilitiesIfNecessary(true)
                .setAllowAudioMixedChannelCountAdaptiveness(true)
        )
        val load = DefaultLoadControl.Builder()
            .setBufferDurationsMs(30_000, 180_000, 1_500, 3_000)
            .setTargetBufferBytes(prefs.bufferMb * 1024 * 1024)
            .setPrioritizeTimeOverSizeThresholds(false)
            .build()
        val extractors = DefaultExtractorsFactory()
            .setConstantBitrateSeekingEnabled(true)
            .setConstantBitrateSeekingAlwaysEnabled(true)
            .setTsExtractorFlags(DefaultTsPayloadReaderFactory.FLAG_DETECT_ACCESS_UNITS or DefaultTsPayloadReaderFactory.FLAG_ALLOW_NON_IDR_KEYFRAMES)
        msf = DefaultMediaSourceFactory(RoutingDataSource.Factory(context), extractors)
        player = ExoPlayer.Builder(context, renderers)
            .setTrackSelector(trackSelector)
            .setLoadControl(load)
            .setMediaSourceFactory(msf)
            .setAudioAttributes(
                androidx.media3.common.AudioAttributes.Builder().setUsage(C.USAGE_MEDIA).setContentType(C.AUDIO_CONTENT_TYPE_MOVIE).build(),
                true
            )
            .setHandleAudioBecomingNoisy(true)
            .setSeekBackIncrementMs(prefs.seekStep * 1000L)
            .setSeekForwardIncrementMs(prefs.seekStep * 1000L)
            .setWakeMode(C.WAKE_MODE_NETWORK)
            .build()
        // effects must be set right after construction, before a surface or media is attached
        fxKey = ""
        if (fx.isNotEmpty()) try {
            player.setVideoEffects(fx); fxKey = key
        } catch (e: Exception) {
            Log.e(TAG, "video effects not supported", e)
            effectsApplied = false
            current?.let { fxBlocked += it.id }
            showToast("تحسين الصورة غير مدعوم على هذا الجهاز")
        }
        playerGen++
        player.setVideoChangeFrameRateStrategy(C.VIDEO_CHANGE_FRAME_RATE_STRATEGY_ONLY_IF_SEAMLESS)
        try {
            audioSessionId = (context.getSystemService(Context.AUDIO_SERVICE) as AudioManager).generateAudioSessionId()
            player.audioSessionId = audioSessionId
        } catch (e: Exception) { Log.w(TAG, "session", e) }
        applyAudioFx()

        player.addListener(object : Player.Listener {
            override fun onIsPlayingChanged(playing: Boolean) { isPlaying = playing }
            override fun onPlaybackStateChanged(state: Int) {
                isBuffering = state == Player.STATE_BUFFERING
                if (state == Player.STATE_READY) { duration = player.duration.coerceAtLeast(0); error = null }
                if (state == Player.STATE_ENDED) onEnded()
            }
            override fun onTracksChanged(t: Tracks) {
                tracks = t
                if (externalSelectPending && externalAudio != null) selectExternalTracks(t)
                embeddedSubsOn = t.groups.any { it.type == C.TRACK_TYPE_TEXT && it.isSelected }
                maybeAutoFetch()
            }
            override fun onVideoSizeChanged(size: VideoSize) { videoSize = size }
            override fun onCues(cueGroup: CueGroup) { embeddedCues = cueGroup.cues; refreshEmbedded() }
            override fun onPlayerError(e: PlaybackException) {
                Log.e(TAG, "player error", e)
                val f = current
                if (effectsApplied && f != null && f.id !in fxBlocked) {
                    // GPU enhancement failed (unsupported format / GPU): turn it off for this file and carry on
                    fxBlocked += f.id
                    showToast("تعذّر تحسين الصورة لهذا الفيديو على هذا الجهاز — تم إيقافه تلقائياً")
                    scope.launch { reopenKeepingPosition() }
                    return
                }
                if (externalAudio != null && f != null) {
                    showToast("تعذّر تشغيل الصوت الخارجي — تمت إزالته")
                    lib.setFileSettings(f.id) { it.copy(externalAudio = null, audioDelayMs = 0) }
                    scope.launch { reopenKeepingPosition() }
                    return
                }
                error = when (e.errorCode) {
                    PlaybackException.ERROR_CODE_DECODER_INIT_FAILED, PlaybackException.ERROR_CODE_DECODING_FORMAT_UNSUPPORTED ->
                        "الجهاز لا يدعم ترميز هذا الملف. جرّب تغيير «مفكك الترميز» إلى FFmpeg من الإعدادات."
                    PlaybackException.ERROR_CODE_IO_FILE_NOT_FOUND -> "الملف غير موجود"
                    PlaybackException.ERROR_CODE_IO_NO_PERMISSION -> "لا توجد صلاحية لقراءة الملف"
                    PlaybackException.ERROR_CODE_IO_NETWORK_CONNECTION_FAILED, PlaybackException.ERROR_CODE_IO_NETWORK_CONNECTION_TIMEOUT -> "انقطع الاتصال بالشبكة"
                    else -> "تعذّر التشغيل: ${e.errorCodeName}"
                }
            }
        })
        player.addAnalyticsListener(object : AnalyticsListener {
            override fun onVideoDecoderInitialized(et: AnalyticsListener.EventTime, decoderName: String, initializedTimestampMs: Long, initializationDurationMs: Long) { videoDecoder = decoderName }
            override fun onAudioDecoderInitialized(et: AnalyticsListener.EventTime, decoderName: String, initializedTimestampMs: Long, initializationDurationMs: Long) { audioDecoder = decoderName }
            override fun onDroppedVideoFrames(et: AnalyticsListener.EventTime, count: Int, elapsedMs: Long) { droppedFrames += count }
            override fun onVideoInputFormatChanged(et: AnalyticsListener.EventTime, format: Format, decoderReuseEvaluation: DecoderReuseEvaluation?) {
                videoFormat = format; onVideoFormat(format)
                val ct = format.colorInfo?.colorTransfer
                if (effectsApplied && (ct == C.COLOR_TRANSFER_ST2084 || ct == C.COLOR_TRANSFER_HLG)) {
                    current?.let { fxBlocked += it.id }
                    showToast("تحسين الصورة لا يعمل مع فيديو HDR — تم إيقافه لهذا الملف")
                    scope.launch { reopenKeepingPosition() }
                }
            }
            override fun onAudioInputFormatChanged(et: AnalyticsListener.EventTime, format: Format, decoderReuseEvaluation: DecoderReuseEvaluation?) { audioFormat = format }
        })
    }

    // =====================================================================
    fun open(file: VideoFile, startAt: Long? = null) {
        saveProgress()
        current = file
        uri = file.uri
        ended = false
        error = null
        droppedFrames = 0
        resetSubtitles()
        val meta = lib.meta(file.metaKey)
        val ep = ShashaApp.metadata.episodeMeta(file)
        if (meta?.isShow == true || file.parsed.isShow) {
            title = meta?.title ?: file.parsed.title
            val s = file.season ?: 1; val e = file.episode
            subtitleLine = buildString {
                if (e != null) append("الموسم $s • الحلقة $e")
                if (!ep?.name.isNullOrBlank()) append("  —  ${ep!!.name}")
            }
        } else {
            title = meta?.title ?: file.parsed.title.ifBlank { file.name }
            subtitleLine = listOfNotNull(meta?.year?.toString(), file.parsed.resolution, file.parsed.hdr).joinToString(" • ")
        }

        val fs = lib.fileSettings(file.id)
        speed = fs.speed
        zoomMode = fs.zoomMode
        externalAudio = fs.externalAudio?.takeIf { p -> !p.startsWith("file://") || File(Uri.decode(p.removePrefix("file://"))).exists() }
        audioDelayMs = fs.audioDelayMs
        audioDelayUs = fs.audioDelayMs * 1000

        val item = MediaItem.Builder().setUri(Uri.parse(file.uri)).setMediaId(file.id).apply {
            val ext = file.name.substringAfterLast('.', "").lowercase()
            when {
                ext == "m3u8" || file.uri.contains(".m3u8") -> setMimeType(MimeTypes.APPLICATION_M3U8)
                ext == "mpd" -> setMimeType(MimeTypes.APPLICATION_MPD)
            }
        }.build()
        // enhancement lives in the player itself: rebuild it when the wanted effects change
        val blocked = file.id in fxBlocked
        val h = resolutionHeight(file)
        val hdr = file.parsed.hdr != null
        val key = if (blocked) "" else VideoEnhance.key(prefs, h, hdr)
        if (key != fxKey) {
            player.release()
            build(if (blocked) emptyList() else VideoEnhance.effects(prefs, h, hdr), key)
        }
        applyTunneling()
        val main = msf.createMediaSource(item)
        val ext = externalAudio
        if (ext != null) {
            player.setMediaSource(MergingMediaSource(main, msf.createMediaSource(MediaItem.fromUri(Uri.parse(ext)))))
            externalSelectPending = true
        } else player.setMediaSource(main)
        player.prepare()
        player.setPlaybackSpeed(speed)
        val resume = startAt ?: if (prefs.resumePlayback) lib.watch(file.id)?.takeIf { !it.finished }?.positionMs ?: 0 else 0
        if (resume > 5000) { player.seekTo(resume); showToast("استئناف من ${com.shasha.player.ui.formatTime(resume)}") }
        player.playWhenReady = true
        watch4k()

        // subtitles: remembered choice > sibling file > embedded > online
        scope.launch {
            val restored = fs.subtitlePath?.let { p ->
                if (p.startsWith("file://") && !File(p.removePrefix("file://")).exists()) false
                else loadSubtitle(p, p.substringAfterLast('/'), secondary = false, remember = false).also { ok ->
                    if (ok) { setSync(fs.subDelayMs, fs.subRatio, persist = false) }
                }
            } ?: false
            fs.secondarySubtitlePath?.let { loadSubtitle(it, it.substringAfterLast('/'), secondary = true, remember = false) }
            if (!restored && prefs.preferLocalSubs) {
                val sibs = withContext(Dispatchers.IO) { Scanner.siblingSubtitles(file.uri) }
                val best = sibs.maxByOrNull { (_, n) ->
                    val l = n.lowercase()
                    (if (Regex("""(\b|[._-])(ar|ara|arabic)(\b|[._-])|عربي""").containsMatchIn(l)) 10 else 0) +
                        (if (l.endsWith(".srt")) 2 else 0)
                }
                if (best != null) loadSubtitle(best.first, best.second, secondary = false, remember = false)
            }
        }
    }

    private fun resolutionHeight(f: VideoFile): Int = when (f.parsed.resolution) {
        "2160p" -> 2160; "1080p", "1080i" -> 1080; "720p" -> 720; "576p" -> 576; "480p" -> 480; "360p" -> 360
        else -> videoSize.height.takeIf { it > 0 } ?: 0
    }

    fun openUri(uriStr: String, name: String) {
        val f = lib.fileByUri(uriStr) ?: LibraryRepository.newFile(uriStr, name, 0, uriStr.substringBeforeLast('/'))
        playlist = listOf(f)
        open(f)
    }

    private fun onEnded() {
        ended = true
        saveProgress()
        if (sleepEndOfFile) { sleepEndOfFile = false; return }
        if (prefs.autoplayNext && isEpisode) nextFile()?.let { open(it) }
    }

    fun nextFile(): VideoFile? {
        val i = playlist.indexOfFirst { it.id == current?.id }
        return if (i >= 0 && i + 1 < playlist.size) playlist[i + 1] else null
    }

    fun playNext() { nextFile()?.let { open(it, 0) } }
    fun playPrev() {
        val i = playlist.indexOfFirst { it.id == current?.id }
        if (i > 0) open(playlist[i - 1], 0)
    }

    fun saveProgress() {
        val f = current ?: return
        if (!::player.isInitialized) return
        val d = player.duration
        if (d > 0 && player.currentPosition > 0) lib.setWatch(f.id, player.currentPosition, d)
    }

    fun togglePlay() {
        if (player.playbackState == Player.STATE_ENDED) { player.seekTo(0); player.play(); return }
        if (player.isPlaying) player.pause() else player.play()
    }

    fun seekBy(ms: Long) {
        val target = (player.currentPosition + ms).coerceIn(0, (player.duration.takeIf { it > 0 } ?: Long.MAX_VALUE))
        player.seekTo(target)
        position = target
    }

    fun seekTo(ms: Long) { player.seekTo(ms.coerceAtLeast(0)); position = ms }

    fun changeSpeed(s: Float) {
        speed = s
        player.setPlaybackSpeed(s)
        current?.let { f -> lib.setFileSettings(f.id) { it.copy(speed = s) } }
    }

    fun setZoom(mode: Int) {
        zoomMode = mode
        current?.let { f -> lib.setFileSettings(f.id) { it.copy(zoomMode = mode) } }
    }

    private var lastSave = 0L

    /** Called ~20x per second from the UI. */
    fun tick() {
        if (!::player.isInitialized) return
        position = player.currentPosition
        buffered = player.bufferedPosition
        if (player.duration > 0) duration = player.duration
        updateVisibleSubs()
        val now = System.currentTimeMillis()
        if (now - lastSave > 10_000 && player.isPlaying) { lastSave = now; saveProgress() }
        if (sleepAtMs in 1..now) { sleepAtMs = 0; player.pause(); showToast("مؤقت النوم: تم الإيقاف") }
    }

    // =====================================================================
    // Subtitles
    private fun resetSubtitles() {
        rawPrimary = null; rawSecondary = null; shiftedPrimary = null
        primaryName = null; secondaryName = null
        delayMs = 0; ratio = 1.0
        visibleBottom = emptyList(); visibleTop = emptyList(); visibleSecondary = emptyList(); visibleBitmaps = emptyList()
        onlineResults = null; onlineError = null
        syncJob?.cancel(); syncProgress = null
        setEmbeddedTextEnabled(true)
    }

    private fun processText(t: String) = ArabicText.process(t, prefs.subFixRtl, prefs.subRemoveHi)

    suspend fun loadSubtitle(path: String, name: String, secondary: Boolean, remember: Boolean = true): Boolean {
        val cues = try {
            withContext(Dispatchers.IO) {
                val bytes = OnlineSubtitles.readBytes(context, path)
                val fps = videoFormat?.frameRate?.takeIf { it > 0 }?.toDouble() ?: 23.976
                SubtitleParser.parse(name, bytes, prefs.subEncoding, fps).map { it.copy(text = processText(it.text)) }
            }
        } catch (e: Exception) {
            Log.w(TAG, "subtitle load", e); showToast("تعذر فتح ملف الترجمة"); return false
        }
        if (cues.isEmpty()) { showToast("ملف الترجمة فارغ أو غير مدعوم"); return false }
        val track = SubtitleTrack(name, cues, path)
        val f = current
        if (secondary) {
            rawSecondary = track; secondaryName = name
            if (remember && f != null) lib.setFileSettings(f.id) { it.copy(secondarySubtitlePath = path) }
        } else {
            rawPrimary = track; primaryName = name
            setEmbeddedTextEnabled(false)
            if (remember && f != null) lib.setFileSettings(f.id) { it.copy(subtitlePath = path, subDelayMs = 0, subRatio = 1.0) }
            delayMs = 0; ratio = 1.0
            rebuildShifted()
            showToast("الترجمة: $name")
        }
        return true
    }

    fun clearExternal(secondary: Boolean) {
        val f = current
        if (secondary) {
            rawSecondary = null; secondaryName = null; visibleSecondary = emptyList()
            f?.let { lib.setFileSettings(it.id) { s -> s.copy(secondarySubtitlePath = null) } }
        } else {
            rawPrimary = null; shiftedPrimary = null; primaryName = null
            visibleBottom = emptyList(); visibleTop = emptyList()
            f?.let { lib.setFileSettings(it.id) { s -> s.copy(subtitlePath = null, subDelayMs = 0, subRatio = 1.0) } }
        }
    }

    /** Reload text with current prefs (encoding / RTL fix changed). */
    fun reloadSubtitles() {
        val p = rawPrimary; val s = rawSecondary
        scope.launch {
            val d = delayMs; val r = ratio
            if (p != null) { loadSubtitle(p.path, p.name, false, remember = false); setSync(d, r, persist = false) }
            if (s != null) loadSubtitle(s.path, s.name, true, remember = false)
        }
    }

    private fun rebuildShifted() {
        val p = rawPrimary ?: run { shiftedPrimary = null; return }
        shiftedPrimary = SubtitleTrack(p.name, AutoSync.apply(p.cues, delayMs, ratio), p.path)
        lastVisibleKey = -1
    }

    fun setSync(offset: Long, r: Double, persist: Boolean = true) {
        delayMs = offset; ratio = r
        rebuildShifted()
        if (persist) current?.let { f -> lib.setFileSettings(f.id) { it.copy(subDelayMs = offset, subRatio = r) } }
    }

    fun adjustDelay(delta: Long) {
        setSync(delayMs + delta, ratio)
        showToast("تأخير الترجمة: ${formatDelay(delayMs)}")
    }

    /** User says: the line [cue] is being spoken right now. */
    fun syncToLine(cue: SubCue) {
        val newOffset = player.currentPosition - (cue.start * ratio).toLong()
        setSync(newOffset, ratio)
        showToast("تمت المزامنة: ${formatDelay(newOffset)}")
    }

    /** Lines around the current time, using the raw (unsynced) cues – for "sync to line". */
    fun linesAroundNow(): List<SubCue> {
        val p = rawPrimary ?: return emptyList()
        val tRaw = ((player.currentPosition - delayMs) / ratio).toLong()
        val i = p.indexNear(tRaw)
        return p.cues.subList((i - 6).coerceAtLeast(0), (i + 8).coerceAtMost(p.cues.size))
    }

    private var lastVisibleKey = -1

    private fun updateVisibleSubs() {
        val sp = shiftedPrimary
        if (sp != null) {
            val cues = sp.at(position)
            val key = cues.hashCode()
            if (key != lastVisibleKey) {
                lastVisibleKey = key
                visibleBottom = cues.filter { !it.top }.map { it.text }
                visibleTop = cues.filter { it.top }.map { it.text }
            }
        }
        val s2 = rawSecondary
        if (s2 != null) {
            val t = ((position - 0)).coerceAtLeast(0)
            val v = s2.at(t).map { it.text }
            if (v != visibleSecondary) visibleSecondary = v
        }
    }

    private fun refreshEmbedded() {
        if (rawPrimary != null) return
        val bottom = ArrayList<String>(); val top = ArrayList<String>(); val bmps = ArrayList<BitmapCue>()
        for (c in embeddedCues) {
            val bmp = c.bitmap
            if (bmp != null) {
                val w = if (c.size != Cue.DIMEN_UNSET) c.size else 0.8f
                val x = if (c.position != Cue.DIMEN_UNSET) (if (c.positionAnchor == Cue.ANCHOR_TYPE_MIDDLE) c.position - w / 2 else c.position) else (1f - w) / 2
                val y = if (c.line != Cue.DIMEN_UNSET && c.lineType == Cue.LINE_TYPE_FRACTION) c.line else 0.8f
                bmps += BitmapCue(bmp, x, y, w)
                continue
            }
            val text = c.text?.toString()?.trim().orEmpty()
            if (text.isEmpty()) continue
            val isTop = c.line != Cue.DIMEN_UNSET && c.lineType == Cue.LINE_TYPE_FRACTION && c.line < 0.4f
            (if (isTop) top else bottom) += processText(text)
        }
        visibleBottom = bottom; visibleTop = top; visibleBitmaps = bmps
    }

    private fun setEmbeddedTextEnabled(enabled: Boolean) {
        if (!::trackSelector.isInitialized) return
        trackSelector.setParameters(trackSelector.buildUponParameters().setTrackTypeDisabled(C.TRACK_TYPE_TEXT, !enabled))
        if (!enabled) { embeddedCues = emptyList(); visibleBitmaps = emptyList() }
    }

    // ---------- track lists ----------
    data class TrackOption(val label: String, val detail: String, val selected: Boolean, val select: () -> Unit)

    private fun langName(code: String?): String {
        if (code.isNullOrBlank() || code == "und") return "غير محدد"
        return try { Locale.forLanguageTag(code).getDisplayLanguage(Locale("ar")).ifBlank { code } } catch (e: Exception) { code }
    }

    fun audioOptions(): List<TrackOption> = tracks.groups.filter { it.type == C.TRACK_TYPE_AUDIO }.flatMap { g ->
        (0 until g.length).map { i ->
            val f = g.getTrackFormat(i)
            val ch = when (f.channelCount) { 1 -> "أحادي"; 2 -> "ستيريو"; 6 -> "5.1"; 8 -> "7.1"; else -> if (f.channelCount > 0) "${f.channelCount}ch" else "" }
            val codec = codecName(f.sampleMimeType)
            TrackOption(
                listOfNotNull(f.label, langName(f.language)).distinct().joinToString(" • "),
                listOf(codec, ch, if (!g.isTrackSupported(i)) "غير مدعوم" else "",
                    if (externalAudio != null && g.mediaTrackGroup.id.startsWith("1:")) "صوت خارجي" else "").filter { it.isNotBlank() }.joinToString(" • "),
                g.isTrackSelected(i),
            ) {
                trackSelector.setParameters(trackSelector.buildUponParameters().setOverrideForType(TrackSelectionOverride(g.mediaTrackGroup, i)))
                current?.let { cf -> lib.setFileSettings(cf.id) { s -> s.copy(audioTrackKey = "${f.language}|${f.label}") } }
            }
        }
    }

    fun embeddedTextOptions(): List<TrackOption> = tracks.groups.filter { it.type == C.TRACK_TYPE_TEXT }.flatMap { g ->
        (0 until g.length).map { i ->
            val f = g.getTrackFormat(i)
            TrackOption(
                listOfNotNull(f.label, langName(f.language)).distinct().joinToString(" • "),
                listOfNotNull(codecName(f.sampleMimeType ?: f.codecs), if (f.selectionFlags and C.SELECTION_FLAG_FORCED != 0) "إجباري" else null).joinToString(" • "),
                rawPrimary == null && g.isTrackSelected(i),
            ) {
                clearExternal(false)
                setEmbeddedTextEnabled(true)
                trackSelector.setParameters(trackSelector.buildUponParameters().setOverrideForType(TrackSelectionOverride(g.mediaTrackGroup, i)))
            }
        }
    }

    fun disableAllSubs() {
        clearExternal(false)
        setEmbeddedTextEnabled(false)
        visibleBottom = emptyList(); visibleTop = emptyList(); visibleBitmaps = emptyList()
    }

    private fun codecName(mime: String?): String = when {
        mime == null -> ""
        mime.contains("avc") -> "H.264"; mime.contains("hevc") -> "HEVC"; mime.contains("av01") -> "AV1"; mime.contains("vp9") -> "VP9"
        mime.contains("mp4a") || mime.contains("aac") -> "AAC"; mime.contains("eac3") -> "E-AC3"; mime.contains("ac3") -> "AC3"
        mime.contains("true-hd") || mime.contains("truehd") -> "TrueHD"; mime.contains("dts") -> "DTS"; mime.contains("opus") -> "Opus"
        mime.contains("vorbis") -> "Vorbis"; mime.contains("flac") -> "FLAC"; mime.contains("mpeg") && mime.startsWith("audio") -> "MP3"
        mime.contains("subrip") -> "SRT"; mime.contains("ssa") || mime.contains("ass") -> "ASS"; mime.contains("pgs") -> "PGS (صورة)"
        mime.contains("vobsub") -> "VobSub (صورة)"; mime.contains("vtt") -> "WebVTT"; mime.contains("dvb") -> "DVB (صورة)"
        else -> mime.substringAfter('/')
    }

    fun codecLabel(mime: String?) = codecName(mime)

    // =====================================================================
    // Online subtitles
    private suspend fun fileHash(): String? {
        val u = uri
        if (hashCache.containsKey(u)) return hashCache[u]
        val h = withContext(Dispatchers.IO) { OnlineSubtitles.movieHash(context, u) }
        hashCache[u] = h
        return h
    }

    private suspend fun query(): OnlineSubtitles.Query {
        val f = current
        return ShashaApp.onlineSubs.buildQuery(f, lib.meta(f?.metaKey), f?.name ?: uri.substringAfterLast('/'), fileHash())
    }

    fun searchOnline(languages: List<String>, customTitle: String? = null) {
        if (!ShashaApp.onlineSubs.hasProviders) { onlineError = "أضف مفتاح OpenSubtitles أو SubDL من الإعدادات أولاً"; return }
        onlineLoading = true; onlineError = null
        scope.launch {
            try {
                var q = query()
                if (!customTitle.isNullOrBlank()) q = q.copy(title = customTitle, imdbId = null, tmdbId = null, hash = null)
                val r = ShashaApp.onlineSubs.search(q, languages)
                onlineResults = r
                if (r.isEmpty()) onlineError = "لا توجد نتائج"
            } catch (e: Exception) {
                onlineError = "فشل البحث: ${e.message}"
            } finally { onlineLoading = false }
        }
    }

    fun downloadOnline(sub: OnlineSub, secondary: Boolean = false, thenSync: Boolean = prefs.autoSyncAfterDownload) {
        val f = current ?: return
        showToast("جاري تحميل الترجمة…")
        scope.launch {
            try {
                val file = ShashaApp.onlineSubs.download(sub, f.id, query())
                if (loadSubtitle("file://" + file.absolutePath, file.name, secondary) && !secondary && thenSync && !sub.hashMatch) {
                    autoSync(false)
                }
            } catch (e: Exception) {
                showToast("فشل التحميل: ${e.message?.take(80)}")
            }
        }
    }

    private fun maybeAutoFetch() {
        val f = current ?: return
        if (autoFetchedFor == f.id) return
        if (!prefs.autoFetchSubs || !ShashaApp.onlineSubs.hasProviders) return
        if (tracks.groups.isEmpty()) return
        autoFetchedFor = f.id
        scope.launch {
            kotlinx.coroutines.delay(2500)   // give local/remembered subtitles a chance first
            if (rawPrimary != null || current?.id != f.id) return@launch
            val want = prefs.subLang1
            val hasEmbedded = tracks.groups.any { g -> g.type == C.TRACK_TYPE_TEXT && (0 until g.length).any { g.getTrackFormat(it).language?.startsWith(want) == true } }
            if (hasEmbedded) return@launch
            try {
                val r = ShashaApp.onlineSubs.search(query(), listOf(want))
                onlineResults = r
                val best = r.firstOrNull { !it.machine } ?: r.firstOrNull() ?: return@launch
                showToast("تم العثور على ترجمة ${langName(want)} تلقائياً")
                downloadOnline(best)
            } catch (e: Exception) { Log.w(TAG, "auto fetch", e) }
        }
    }

    // =====================================================================
    // Auto sync
    fun autoSync(accurate: Boolean) {
        val p = rawPrimary ?: run { showToast("حمّل ملف ترجمة أولاً"); return }
        syncJob?.cancel()
        syncProgress = 0f; syncStatus = "تحليل الصوت…"
        syncJob = scope.launch {
            try {
                val lang = if (externalAudio == null) audioFormat?.language else null
                val r = AutoSync.syncToAudio(context, uri, p.cues, player.duration.coerceAtLeast(0), accurate, lang) { pr, msg ->
                    scope.launch { syncProgress = pr; syncStatus = msg }
                }
                applySyncResult(p, r, if (r.reliable) "✓ تمت المزامنة تلقائياً: " else "⚠ مزامنة بثقة منخفضة: ")
            } catch (e: AutoSync.SyncException) {
                showToast(e.message ?: "فشلت المزامنة")
            } catch (e: kotlinx.coroutines.CancellationException) {
                throw e
            } catch (e: Exception) {
                Log.e(TAG, "sync", e); showToast("فشلت المزامنة: ${e.message?.take(80)}")
            } finally { syncProgress = null }
        }
    }

    private suspend fun applySyncResult(p: SubtitleTrack, r: AutoSync.Result, prefix: String) {
        val fr = if (r.ratio != 1.0) " • تصحيح سرعة ×%.4f".format(r.ratio) else ""
        if (!r.plan.isSplit) {
            setSync(r.offsetMs, r.ratio)
            showToast(prefix + formatDelay(r.offsetMs) + fr)
            return
        }
        // different cut of the film: each part gets its own offset → save as a new, fully synced subtitle file
        val f = current ?: return
        val synced = SyncMath.apply(p.cues, r.plan)
        val out = withContext(Dispatchers.IO) {
            val dir = File(context.filesDir, "subs/${f.id}").apply { mkdirs() }
            File(dir, "synced_" + p.name.substringBeforeLast('.').take(80) + ".srt").apply { writeText(SyncMath.toSrt(synced)) }
        }
        if (loadSubtitle("file://" + out.absolutePath, p.name, secondary = false))
            showToast("✓ مزامنة على ${r.plan.pieces.size} أجزاء (نسخة الترجمة فيها مشهد مختلف): " +
                r.plan.pieces.joinToString(" / ") { formatDelay(it.offsetMs) } + fr)
    }

    fun cancelSync() { syncJob?.cancel(); syncProgress = null }

    /** Use the secondary subtitle (assumed in sync, e.g. English that matched by hash) as timing reference. */
    fun syncToSecondary() {
        val p = rawPrimary ?: return
        val ref = rawSecondary ?: run { showToast("حمّل ترجمة ثانية متزامنة كمرجع"); return }
        scope.launch {
            syncProgress = 0.5f; syncStatus = "مطابقة مع الترجمة المرجعية…"
            try {
                val r = AutoSync.syncToReference(ref.cues, p.cues)
                applySyncResult(p, r, "✓ تمت المزامنة مع المرجع: ")
            } catch (e: Exception) { showToast("فشلت المزامنة") } finally { syncProgress = null }
        }
    }

    // =====================================================================
    // Video / audio processing
    val enhanceActive get() = effectsApplied

    fun applyEnhancement() {
        enhanceJob?.cancel()
        VideoEnhance.limit4k = false
        current?.let { fxBlocked.remove(it.id) }
        reopenKeepingPosition()
    }

    private var enhanceJob: Job? = null

    /** 4K output is heavy: if the TV keeps dropping frames, fall back to 1080p for this session. */
    private fun watch4k() {
        fpsWatch?.cancel()
        if (!upscaled4k) return
        fpsWatch = scope.launch {
            kotlinx.coroutines.delay(8000)                // let playback settle
            var last = droppedFrames
            var bad = 0
            while (upscaled4k) {
                kotlinx.coroutines.delay(5000)
                val d = droppedFrames - last; last = droppedFrames
                if (::player.isInitialized && player.isPlaying) {
                    bad = if (d > 12) bad + 1 else 0      // ~10% of frames lost over 5 s
                    if (bad >= 2) {
                        VideoEnhance.limit4k = true
                        showToast("التلفزيون ما لحق على رفع 4K — تم التحويل إلى 1080p للحفاظ على سلاسة الصورة")
                        reopenKeepingPosition()
                        return@launch
                    }
                }
            }
        }
    }

    /** For step-by-step adjustments: rebuild once the user stops pressing. */
    fun applyEnhancementSoon() {
        enhanceJob?.cancel()
        enhanceJob = scope.launch { kotlinx.coroutines.delay(700); applyEnhancement() }
    }

    /** Re-open the current file at the same position (player rebuilt if needed, per-file settings restored). */
    fun reopenKeepingPosition() {
        val f = current ?: return
        val pos = if (::player.isInitialized) player.currentPosition else 0L
        val playing = !::player.isInitialized || player.playWhenReady
        saveProgress()
        error = null
        open(f, pos)
        player.playWhenReady = playing
    }

    // =====================================================================
    // External audio track + audio delay
    private fun selectExternalTracks(t: Tracks) {
        val audio = t.groups.filter { it.type == C.TRACK_TYPE_AUDIO }
        val ext = audio.firstOrNull { it.mediaTrackGroup.id.startsWith("1:") } ?: audio.lastOrNull() ?: return
        val b = trackSelector.buildUponParameters().setOverrideForType(TrackSelectionOverride(ext.mediaTrackGroup, 0))
        val videos = t.groups.filter { it.type == C.TRACK_TYPE_VIDEO }
        if (videos.size > 1) videos.firstOrNull { it.mediaTrackGroup.id.startsWith("0:") }?.let {
            b.setOverrideForType(TrackSelectionOverride(it.mediaTrackGroup, 0))
        }
        trackSelector.setParameters(b)
        externalSelectPending = false
    }

    /** Use an audio file (or another video's audio) from storage, network share or a URL as the sound track. */
    fun setExternalAudio(path: String?, name: String? = null) {
        val f = current ?: return
        lib.setFileSettings(f.id) { it.copy(externalAudio = path, audioDelayMs = 0) }
        reopenKeepingPosition()
        showToast(if (path == null) "تمت إزالة الصوت الخارجي" else "الصوت: ${name ?: path.substringAfterLast('/')} — جرّب «مزامنة الصوت تلقائياً»")
    }

    fun setAudioDelay(ms: Long, persist: Boolean = true) {
        audioDelayMs = ms
        audioDelayUs = ms * 1000
        applyTunneling()
        if (persist) current?.let { f -> lib.setFileSettings(f.id) { it.copy(audioDelayMs = ms) } }
    }

    fun adjustAudioDelay(delta: Long) {
        setAudioDelay(audioDelayMs + delta)
        showToast("تأخير الصوت: ${formatDelay(audioDelayMs)}")
    }

    /** Line the external audio up with the video by comparing it with the file's own sound. */
    fun autoSyncAudio() {
        val ext = externalAudio ?: run { showToast("أضف مسار صوت خارجي أولاً"); return }
        syncJob?.cancel()
        syncProgress = 0f; syncStatus = "تحليل الصوت…"
        syncJob = scope.launch {
            try {
                val r = AutoSync.syncExternalAudio(context, uri, null, ext, player.duration.coerceAtLeast(0)) { pr, msg ->
                    scope.launch { syncProgress = pr; syncStatus = msg }
                }
                if (r.speedMismatch != null) {
                    showToast("⚠ هذا الصوت بسرعة مختلفة عن الفيديو (نسخة 25 إطار PAL). استخدم صوتاً من نسخة بنفس السرعة.")
                } else {
                    setAudioDelay(r.delayMs)
                    showToast((if (r.z >= 8) "✓ تمت مزامنة الصوت: " else "⚠ مزامنة بثقة منخفضة: ") + formatDelay(r.delayMs))
                }
            } catch (e: AutoSync.SyncException) {
                showToast(e.message ?: "فشلت المزامنة")
            } catch (e: kotlinx.coroutines.CancellationException) {
                throw e
            } catch (e: Exception) {
                Log.e(TAG, "audio sync", e); showToast("فشلت مزامنة الصوت: ${e.message?.take(80)}")
            } finally { syncProgress = null }
        }
    }

    fun applyAudioFx() {
        if (audioSessionId == C.AUDIO_SESSION_ID_UNSET) return
        try {
            if (prefs.volumeBoost > 0) {
                val le = loudness ?: LoudnessEnhancer(audioSessionId).also { loudness = it }
                le.setTargetGain(prefs.volumeBoost * 100)
                le.enabled = true
            } else loudness?.enabled = false
        } catch (e: Exception) { Log.w(TAG, "loudness", e) }
        if (Build.VERSION.SDK_INT >= 28) try {
            if (prefs.nightMode) {
                val dp = dynamics ?: run {
                    val cfg = DynamicsProcessing.Config.Builder(
                        DynamicsProcessing.VARIANT_FAVOR_FREQUENCY_RESOLUTION, 2,
                        false, 0, true, 1, false, 0, true
                    ).build()
                    DynamicsProcessing(0, audioSessionId, cfg).also { dynamics = it }
                }
                // compress loud explosions, lift quiet dialogue
                dp.setMbcBandAllChannelsTo(0, DynamicsProcessing.MbcBand(true, 20000f, 3f, 120f, 4f, -32f, 6f, -80f, 1f, 6f, 4f))
                dp.setLimiterAllChannelsTo(DynamicsProcessing.Limiter(true, true, 0, 1f, 60f, 10f, -3f, 0f))
                dp.enabled = true
            } else dynamics?.enabled = false
        } catch (e: Exception) { Log.w(TAG, "dynamics", e) }
    }

    fun release() {
        saveProgress()
        syncJob?.cancel()
        scope.cancel()
        try { loudness?.release() } catch (_: Exception) {}
        try { dynamics?.release() } catch (_: Exception) {}
        if (::player.isInitialized) player.release()
        lib.saveNow()
    }

    companion object {
        const val TAG = "Player"
        fun formatDelay(ms: Long): String = (if (ms > 0) "+" else if (ms < 0) "−" else "") + "%.2f ث".format(kotlin.math.abs(ms) / 1000.0)
    }
}
