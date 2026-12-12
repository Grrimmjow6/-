@file:OptIn(androidx.media3.common.util.UnstableApi::class)

package com.shasha.player.player

import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.view.Display
import android.view.WindowManager
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.media3.common.Format
import com.shasha.player.ShashaApp
import com.shasha.player.data.VideoFile
import com.shasha.player.ui.ShashaTheme
import kotlin.math.abs
import kotlin.math.roundToInt

class PlayerActivity : ComponentActivity() {
    private lateinit var controller: PlayerController
    private var originalModeId = 0
    private var switchedFps = 0f

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        WindowCompat.setDecorFitsSystemWindows(window, false)
        WindowInsetsControllerCompat(window, window.decorView).apply {
            hide(WindowInsetsCompat.Type.systemBars())
            systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        }
        originalModeId = window.attributes.preferredDisplayModeId

        controller = PlayerController(this) { f -> runOnUiThread { matchFrameRate(f) } }
        controller.build()
        handleIntent(intent)

        setContent {
            ShashaTheme {
                PlayerScreen(controller, onExit = { finish() })
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        handleIntent(intent)
    }

    private fun handleIntent(intent: Intent) {
        val lib = ShashaApp.library
        val fileId = intent.getStringExtra(EXTRA_FILE_ID)
        val start = intent.getLongExtra(EXTRA_START, -1L).takeIf { it >= 0 }
        if (fileId != null) {
            val f = lib.file(fileId) ?: return finish()
            controller.playlist = buildPlaylist(f)
            controller.open(f, start)
            return
        }
        val data = intent.data ?: return finish()
        val name = intent.getStringExtra(EXTRA_TITLE) ?: data.lastPathSegment?.substringAfterLast('/') ?: "video"
        controller.openUri(data.toString(), name)
    }

    private fun buildPlaylist(f: VideoFile): List<VideoFile> {
        val lib = ShashaApp.library
        val t = lib.titles.value.firstOrNull { title -> title.files.any { it.id == f.id } }
        return when {
            t != null && t.isShow -> t.files
            else -> listOf(f)
        }
    }

    /** Auto Frame Rate: switch the TV's refresh rate to match the film (24p/25p/30p…) to remove judder. */
    private fun matchFrameRate(f: Format) {
        if (!ShashaApp.prefs.autoFrameRate) return
        val fps = f.frameRate
        if (fps <= 0f || abs(fps - switchedFps) < 0.01f) return
        try {
            @Suppress("DEPRECATION")
            val display: Display = (if (Build.VERSION.SDK_INT >= 30) display else windowManager.defaultDisplay) ?: return
            val cur = display.mode
            val candidates = display.supportedModes.filter { it.physicalWidth == cur.physicalWidth && it.physicalHeight == cur.physicalHeight }
            fun score(r: Float): Double? {
                val k = (r / fps).roundToInt()
                if (k < 1) return null
                val err = abs(r - k * fps) / (k * fps)
                return if (err < 0.0012) err + k * 0.00001 else null
            }
            val curScore = score(cur.refreshRate)
            val best = candidates.mapNotNull { m -> score(m.refreshRate)?.let { m to it } }.minByOrNull { it.second }?.first
            if (best != null && (curScore == null || best.modeId != cur.modeId && (score(best.refreshRate) ?: 1.0) + 0.0005 < curScore)) {
                window.attributes = window.attributes.also { it.preferredDisplayModeId = best.modeId }
                controller.showToast("مطابقة معدل الإطارات: ${"%.3f".format(fps)} → ${"%.2f".format(best.refreshRate)}Hz")
            }
            switchedFps = fps
        } catch (_: Exception) { }
    }

    override fun onPause() {
        super.onPause()
        controller.saveProgress()
        if (Build.VERSION.SDK_INT < 24 || !isInPictureInPictureMode) controller.player.pause()
    }

    override fun onDestroy() {
        controller.release()
        if (originalModeId != window.attributes.preferredDisplayModeId)
            window.attributes = window.attributes.also { it.preferredDisplayModeId = originalModeId }
        super.onDestroy()
    }

    companion object {
        const val EXTRA_FILE_ID = "file_id"
        const val EXTRA_START = "start"
        const val EXTRA_TITLE = "title"

        fun play(context: Context, fileId: String, startAt: Long? = null) {
            context.startActivity(Intent(context, PlayerActivity::class.java).putExtra(EXTRA_FILE_ID, fileId).apply {
                if (startAt != null) putExtra(EXTRA_START, startAt)
            })
        }
    }
}
