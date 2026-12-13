@file:OptIn(androidx.media3.common.util.UnstableApi::class)

package com.shasha.player.player

import android.view.KeyEvent as AKeyEvent
import androidx.activity.compose.BackHandler
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.slideOutHorizontally
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.foundation.background
import androidx.compose.foundation.focusable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Audiotrack
import androidx.compose.material.icons.filled.ClosedCaption
import androidx.compose.material.icons.filled.FastForward
import androidx.compose.material.icons.filled.FastRewind
import androidx.compose.material.icons.filled.MoreHoriz
import androidx.compose.material.icons.filled.Pause
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.SkipNext
import androidx.compose.material.icons.filled.SkipPrevious
import androidx.compose.material.icons.filled.Speed
import androidx.compose.material.icons.filled.Sync
import androidx.compose.material.icons.filled.Tune
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.LinearProgressIndicator
import com.shasha.player.ui.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.input.key.KeyEventType
import androidx.compose.ui.input.key.key
import androidx.compose.ui.input.key.onKeyEvent
import androidx.compose.ui.input.key.onPreviewKeyEvent
import androidx.compose.ui.input.key.type
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.media3.ui.AspectRatioFrameLayout
import androidx.media3.ui.PlayerView
import com.shasha.player.subs.SubtitleLayer
import com.shasha.player.ui.C
import com.shasha.player.ui.IconCircleButton
import com.shasha.player.ui.PillButton
import com.shasha.player.ui.T
import com.shasha.player.ui.formatTime
import kotlinx.coroutines.delay
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

enum class Panel { NONE, SUBS, STYLE, SYNC, SYNC_LINE, ONLINE, BROWSE, AUDIO, AUDIO_FILE, AUDIO_LIB, AUDIO_URL, SPEED, VIDEO, MORE }

@Composable
fun PlayerScreen(c: PlayerController, onExit: () -> Unit) {
    var controls by remember { mutableStateOf(true) }
    var panel by remember { mutableStateOf(Panel.NONE) }
    var lastInput by remember { mutableLongStateOf(System.currentTimeMillis()) }
    val rootFocus = remember { FocusRequester() }
    val playFocus = remember { FocusRequester() }
    val seekFocus = remember { FocusRequester() }
    var focusTarget by remember { mutableStateOf(0) } // 0 none, 1 play, 2 seek

    // ticker
    LaunchedEffect(Unit) { while (true) { c.tick(); delay(50) } }

    // auto hide controls
    LaunchedEffect(lastInput, controls, c.isPlaying, panel) {
        if (controls && panel == Panel.NONE && c.isPlaying) {
            delay(5000)
            controls = false
        }
    }
    LaunchedEffect(controls, panel) {
        if (!controls && panel == Panel.NONE) { delay(30); try { rootFocus.requestFocus() } catch (_: Exception) {} }
    }
    LaunchedEffect(controls, focusTarget) {
        if (controls && panel == Panel.NONE) {
            delay(60)
            try { if (focusTarget == 2) seekFocus.requestFocus() else playFocus.requestFocus() } catch (_: Exception) {}
            focusTarget = 0
        }
    }

    fun show(target: Int = 1) { controls = true; focusTarget = target; lastInput = System.currentTimeMillis() }

    BackHandler {
        when {
            panel != Panel.NONE -> { panel = when (panel) { Panel.STYLE, Panel.SYNC, Panel.ONLINE, Panel.BROWSE -> Panel.SUBS; Panel.SYNC_LINE -> Panel.SYNC; Panel.AUDIO_FILE, Panel.AUDIO_LIB, Panel.AUDIO_URL -> Panel.AUDIO; else -> Panel.NONE } }
            controls -> controls = false
            else -> onExit()
        }
    }

    fun seekStep(repeat: Int): Long = when {
        repeat > 20 -> 120_000L
        repeat > 8 -> 60_000L
        repeat > 2 -> 30_000L
        else -> c.prefs.seekStep * 1000L
    }

    Box(
        Modifier.fillMaxSize().background(Color.Black)
            .onPreviewKeyEvent { e ->
                lastInput = System.currentTimeMillis()
                if (e.type != KeyEventType.KeyDown) return@onPreviewKeyEvent false
                when (e.nativeKeyEvent.keyCode) {
                    AKeyEvent.KEYCODE_MEDIA_PLAY_PAUSE, AKeyEvent.KEYCODE_HEADSETHOOK -> { c.togglePlay(); show(); true }
                    AKeyEvent.KEYCODE_MEDIA_PLAY -> { c.player.play(); true }
                    AKeyEvent.KEYCODE_MEDIA_PAUSE -> { c.player.pause(); show(); true }
                    AKeyEvent.KEYCODE_MEDIA_FAST_FORWARD -> { c.seekBy(30_000); show(2); true }
                    AKeyEvent.KEYCODE_MEDIA_REWIND -> { c.seekBy(-30_000); show(2); true }
                    AKeyEvent.KEYCODE_MEDIA_NEXT, AKeyEvent.KEYCODE_CHANNEL_UP -> { c.playNext(); true }
                    AKeyEvent.KEYCODE_MEDIA_PREVIOUS, AKeyEvent.KEYCODE_CHANNEL_DOWN -> { c.playPrev(); true }
                    AKeyEvent.KEYCODE_CAPTIONS -> { panel = Panel.SUBS; true }
                    AKeyEvent.KEYCODE_MENU -> { panel = if (panel == Panel.NONE) Panel.MORE else Panel.NONE; true }
                    AKeyEvent.KEYCODE_INFO, AKeyEvent.KEYCODE_GUIDE -> { panel = Panel.MORE; true }
                    AKeyEvent.KEYCODE_MEDIA_AUDIO_TRACK -> { panel = Panel.AUDIO; true }
                    else -> false
                }
            }
            .focusRequester(rootFocus)
            .focusable()
            .onKeyEvent { e ->
                if (controls || panel != Panel.NONE) return@onKeyEvent false
                if (e.type != KeyEventType.KeyDown) return@onKeyEvent false
                val rep = e.nativeKeyEvent.repeatCount
                when (e.key) {
                    Key.DirectionRight -> { c.seekBy(seekStep(rep)); show(2); true }
                    Key.DirectionLeft -> { c.seekBy(-seekStep(rep)); show(2); true }
                    Key.DirectionCenter, Key.Enter, Key.NumPadEnter -> { c.togglePlay(); show(); true }
                    Key.DirectionUp, Key.DirectionDown -> { show(); true }
                    else -> false
                }
            }
    ) {
        // ---------------- video ----------------
        key(c.playerGen) {
            AndroidView(
                factory = { ctx ->
                    PlayerView(ctx).apply {
                        useController = false
                        subtitleView?.visibility = android.view.View.GONE
                        setShutterBackgroundColor(android.graphics.Color.BLACK)
                        setKeepContentOnPlayerReset(true)
                        isFocusable = false
                        isFocusableInTouchMode = false
                        player = c.player
                    }
                },
                update = { v ->
                    if (v.player !== c.player) v.player = c.player
                    v.resizeMode = when (c.zoomMode) {
                        1 -> AspectRatioFrameLayout.RESIZE_MODE_FILL
                        2 -> AspectRatioFrameLayout.RESIZE_MODE_ZOOM
                        else -> AspectRatioFrameLayout.RESIZE_MODE_FIT
                    }
                },
                modifier = Modifier.fillMaxSize().graphicsLayer { scaleX = c.zoomScale; scaleY = c.zoomScale },
            )
        }

        // ---------------- subtitles ----------------
        val previewing = panel == Panel.STYLE && c.visibleBottom.isEmpty()
        SubtitleLayer(
            primary = if (previewing) listOf("‏هذا مثال على شكل الترجمة\nThis is how subtitles look") else c.visibleBottom,
            primaryTop = c.visibleTop,
            secondary = c.visibleSecondary,
            bitmaps = c.visibleBitmaps,
            prefs = c.prefs,
            controlsVisible = controls && panel == Panel.NONE,
        )

        if (c.isBuffering && c.error == null) CircularProgressIndicator(Modifier.align(Alignment.Center).size(64.dp), color = C.Accent, strokeWidth = 5.dp)

        // ---------------- controls ----------------
        AnimatedVisibility(controls && panel == Panel.NONE, enter = fadeIn(), exit = fadeOut()) {
            Controls(c, playFocus, seekFocus, onPanel = { panel = it }, onInteract = { lastInput = System.currentTimeMillis() })
        }

        // skip intro (episodes, first minutes)
        if (c.isEpisode && c.position in 20_000..240_000 && panel == Panel.NONE && !c.ended) {
            Box(Modifier.align(Alignment.BottomStart).padding(start = 48.dp, bottom = if (controls) 200.dp else 60.dp)) {
                PillButton("تخطي المقدمة ⏭", onClick = { c.seekBy(c.prefs.skipIntroSec * 1000L) })
            }
        }

        // up next
        val remaining = c.duration - c.position
        val next = c.nextFile()
        if (next != null && c.duration > 300_000 && remaining in 1..25_000 && panel == Panel.NONE) {
            Column(
                Modifier.align(Alignment.BottomEnd).padding(48.dp).width(360.dp)
                    .background(C.Surface.copy(alpha = 0.95f), RoundedCornerShape(16.dp)).padding(18.dp)
            ) {
                Text("الحلقة التالية خلال ${remaining / 1000} ث", T.small.copy(color = C.Accent2))
                Text(next.name.substringBeforeLast('.'), T.bodyStrong, maxLines = 2, overflow = TextOverflow.Ellipsis)
                Spacer(Modifier.height(10.dp))
                PillButton("شغّل الآن", Icons.Filled.SkipNext, primary = true) { c.playNext() }
            }
        }

        // ---------------- auto-sync progress ----------------
        c.syncProgress?.let { p ->
            Column(
                Modifier.align(Alignment.TopCenter).padding(top = 40.dp).width(440.dp)
                    .background(C.Surface.copy(alpha = 0.95f), RoundedCornerShape(14.dp)).padding(16.dp)
            ) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Icon(Icons.Filled.Sync, null, tint = C.Accent); Spacer(Modifier.width(10.dp))
                    Text("مزامنة تلقائية للترجمة", T.bodyStrong)
                }
                Spacer(Modifier.height(6.dp))
                Text(c.syncStatus, T.small)
                Spacer(Modifier.height(8.dp))
                LinearProgressIndicator(progress = { p }, modifier = Modifier.fillMaxWidth().height(6.dp).clip(RoundedCornerShape(3.dp)), color = C.Accent, trackColor = C.Surface3)
            }
        }

        // ---------------- toast ----------------
        var toastVisible by remember { mutableStateOf(false) }
        LaunchedEffect(c.toastSeq) { if (c.toastSeq > 0) { toastVisible = true; delay(2800); toastVisible = false } }
        AnimatedVisibility(toastVisible, Modifier.align(Alignment.TopCenter).padding(top = if (c.syncProgress != null) 150.dp else 36.dp),
            enter = fadeIn() + slideInVertically(), exit = fadeOut() + slideOutVertically()) {
            Text(c.toast ?: "", T.bodyStrong, Modifier.background(Color.Black.copy(alpha = 0.8f), RoundedCornerShape(22.dp)).padding(horizontal = 22.dp, vertical = 10.dp))
        }

        // ---------------- error ----------------
        c.error?.let { err ->
            Column(Modifier.align(Alignment.Center).width(560.dp).background(C.Surface, RoundedCornerShape(16.dp)).padding(24.dp),
                horizontalAlignment = Alignment.CenterHorizontally) {
                Text("⚠", T.hero.copy(color = C.Bad))
                Text(err, T.bodyStrong)
                Spacer(Modifier.height(14.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    PillButton("إعادة المحاولة", primary = true) { c.error = null; c.player.prepare(); c.player.play() }
                    PillButton("رجوع") { onExit() }
                }
            }
        }

        // ---------------- side panels ----------------
        AnimatedVisibility(
            panel != Panel.NONE, Modifier.align(Alignment.CenterEnd).fillMaxHeight(),
            enter = slideInHorizontally { -it } + fadeIn(), exit = slideOutHorizontally { -it } + fadeOut(),
        ) {
            Box(Modifier.fillMaxHeight().width(470.dp).background(Brush.horizontalGradient(listOf(C.Bg.copy(alpha = 0.97f), C.Bg.copy(alpha = 0.92f))))) {
                PlayerPanels(c, panel, onPanel = { panel = it })
            }
        }
    }

    LaunchedEffect(Unit) { delay(300); try { playFocus.requestFocus() } catch (_: Exception) {} }
}

@Composable
private fun Controls(
    c: PlayerController,
    playFocus: FocusRequester,
    seekFocus: FocusRequester,
    onPanel: (Panel) -> Unit,
    onInteract: () -> Unit,
) {
    Box(Modifier.fillMaxSize()) {
        // top
        Box(Modifier.fillMaxWidth().height(170.dp).background(Brush.verticalGradient(listOf(Color.Black.copy(alpha = 0.85f), Color.Transparent))))
        Row(Modifier.fillMaxWidth().padding(horizontal = 48.dp, vertical = 30.dp), verticalAlignment = Alignment.Top) {
            Column(Modifier.weight(1f)) {
                Text(c.title, T.h1, maxLines = 1, overflow = TextOverflow.Ellipsis)
                if (c.subtitleLine.isNotBlank()) Text(c.subtitleLine, T.body.copy(color = C.Accent2), maxLines = 1)
            }
            var clock by remember { mutableStateOf("") }
            LaunchedEffect(Unit) { while (true) { clock = SimpleDateFormat("h:mm a", Locale("ar")).format(Date()); delay(15_000) } }
            Column(horizontalAlignment = Alignment.End) {
                Text(clock, T.h2)
                if (c.duration > 0) {
                    val endAt = System.currentTimeMillis() + ((c.duration - c.position) / c.speed).toLong()
                    Text("ينتهي " + SimpleDateFormat("h:mm a", Locale("ar")).format(Date(endAt)), T.small)
                }
            }
        }

        // bottom
        Box(Modifier.align(Alignment.BottomCenter).fillMaxWidth().height(260.dp).background(Brush.verticalGradient(listOf(Color.Transparent, Color.Black.copy(alpha = 0.92f)))))
        Column(Modifier.align(Alignment.BottomCenter).fillMaxWidth().padding(horizontal = 48.dp, vertical = 28.dp)) {
            CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Ltr) {
                SeekBar(c, seekFocus, onInteract)
            }
            Spacer(Modifier.height(14.dp))
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Ltr) {
                    Row(horizontalArrangement = Arrangement.spacedBy(14.dp), verticalAlignment = Alignment.CenterVertically) {
                        if (c.playlist.size > 1) IconCircleButton(Icons.Filled.SkipPrevious, size = 46.dp) { c.playPrev() }
                        IconCircleButton(Icons.Filled.FastRewind, size = 46.dp) { c.seekBy(-c.prefs.seekStep * 1000L) }
                        IconCircleButton(if (c.isPlaying) Icons.Filled.Pause else Icons.Filled.PlayArrow, Modifier.focusRequester(playFocus), size = 62.dp) { c.togglePlay() }
                        IconCircleButton(Icons.Filled.FastForward, size = 46.dp) { c.seekBy(c.prefs.seekStep * 1000L) }
                        if (c.hasNext) IconCircleButton(Icons.Filled.SkipNext, size = 46.dp) { c.playNext() }
                    }
                }
                Spacer(Modifier.weight(1f))
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    PillButton("الترجمة", Icons.Filled.ClosedCaption) { onPanel(Panel.SUBS) }
                    PillButton("مزامنة", Icons.Filled.Sync) { onPanel(Panel.SYNC) }
                    PillButton("الصوت", Icons.Filled.Audiotrack) { onPanel(Panel.AUDIO) }
                    PillButton("الصورة", Icons.Filled.Tune) { onPanel(Panel.VIDEO) }
                    PillButton(if (c.speed != 1f) "×${c.speed}" else "السرعة", Icons.Filled.Speed) { onPanel(Panel.SPEED) }
                    IconCircleButton(Icons.Filled.MoreHoriz, size = 48.dp) { onPanel(Panel.MORE) }
                }
            }
        }
    }
}

@Composable
private fun SeekBar(c: PlayerController, focus: FocusRequester, onInteract: () -> Unit) {
    var focused by remember { mutableStateOf(false) }
    Column {
        BoxWithConstraints(
            Modifier.fillMaxWidth().height(28.dp)
                .focusRequester(focus)
                .onFocusChanged { focused = it.isFocused }
                .onPreviewKeyEvent { e ->
                    if (e.type != KeyEventType.KeyDown) return@onPreviewKeyEvent false
                    val rep = e.nativeKeyEvent.repeatCount
                    val step = when { rep > 20 -> 120_000L; rep > 8 -> 60_000L; rep > 2 -> 30_000L; else -> c.prefs.seekStep * 1000L }
                    when (e.key) {
                        Key.DirectionRight -> { c.seekBy(step); onInteract(); true }
                        Key.DirectionLeft -> { c.seekBy(-step); onInteract(); true }
                        Key.DirectionCenter, Key.Enter -> { c.togglePlay(); true }
                        else -> false
                    }
                }
                .focusable(),
            contentAlignment = Alignment.CenterStart,
        ) {
            val d = c.duration.coerceAtLeast(1)
            val p = (c.position.toFloat() / d).coerceIn(0f, 1f)
            val b = (c.buffered.toFloat() / d).coerceIn(0f, 1f)
            val h = if (focused) 8.dp else 5.dp
            Box(Modifier.fillMaxWidth().height(h).clip(RoundedCornerShape(4.dp)).background(Color.White.copy(alpha = 0.22f)))
            Box(Modifier.fillMaxWidth(b).height(h).clip(RoundedCornerShape(4.dp)).background(Color.White.copy(alpha = 0.35f)))
            Box(Modifier.fillMaxWidth(p).height(h).clip(RoundedCornerShape(4.dp)).background(C.Accent))
            val thumb = if (focused) 22.dp else 0.dp
            Box(Modifier.padding(start = (maxWidth - thumb) * p).size(thumb).clip(RoundedCornerShape(50)).background(Color.White))
        }
        Row(Modifier.fillMaxWidth().padding(top = 4.dp)) {
            Text(formatTime(c.position), T.bodyStrong.copy(fontSize = 14.sp))
            Spacer(Modifier.weight(1f))
            Text("-" + formatTime((c.duration - c.position).coerceAtLeast(0)) + "  /  " + formatTime(c.duration), T.body.copy(fontSize = 14.sp))
        }
    }
}
