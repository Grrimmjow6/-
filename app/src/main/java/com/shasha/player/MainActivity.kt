package com.shasha.player

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.provider.Settings
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.ContextCompat
import androidx.core.view.WindowCompat
import com.shasha.player.data.Scanner
import com.shasha.player.ui.AppRoot
import com.shasha.player.ui.ShashaTheme
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch

class MainActivity : ComponentActivity() {
    private val permLauncher = registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { scan(force = true) }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        WindowCompat.setDecorFitsSystemWindows(window, false)
        setContent { ShashaTheme { androidx.compose.foundation.layout.Box { AppRoot(); CrashReportDialog() } } }
        requestStorage()
    }

    private fun requestStorage() {
        val perms = if (Build.VERSION.SDK_INT >= 33) arrayOf(Manifest.permission.READ_MEDIA_VIDEO)
        else arrayOf(Manifest.permission.READ_EXTERNAL_STORAGE)
        val missing = perms.filter { ContextCompat.checkSelfPermission(this, it) != PackageManager.PERMISSION_GRANTED }
        if (missing.isNotEmpty()) permLauncher.launch(missing.toTypedArray()) else scan(force = false)

        // "All files" access lets us read subtitle files next to the videos (Android 11+)
        val prefs = ShashaApp.prefs
        if (Build.VERSION.SDK_INT >= 30 && !Environment.isExternalStorageManager() && !prefs.askedAllFiles) {
            prefs.askedAllFiles = true
            try {
                startActivity(Intent(Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION, Uri.parse("package:$packageName")))
            } catch (e: Exception) {
                try { startActivity(Intent(Settings.ACTION_MANAGE_ALL_FILES_ACCESS_PERMISSION)) } catch (_: Exception) { }
            }
        }
    }

    private fun scan(force: Boolean) {
        val prefs = ShashaApp.prefs
        val lib = ShashaApp.library
        val stale = System.currentTimeMillis() - prefs.lastScan > 3 * 3600_000L
        if (!force && !stale && lib.db.value.files.isNotEmpty()) {
            ShashaApp.appScope.launch { ShashaApp.metadata.identifyAll() }
            return
        }
        runScan(this)
    }

    companion object {
        fun runScan(activity: ComponentActivity) {
            val lib = ShashaApp.library
            if (lib.scanning.value) return
            lib.scanning.value = true
            ShashaApp.appScope.launch(Dispatchers.IO) {
                try {
                    Scanner.scanAll(activity.applicationContext, lib) { lib.scanStatus.value = it }
                    ShashaApp.prefs.lastScan = System.currentTimeMillis()
                    ShashaApp.metadata.identifyAll { lib.scanStatus.value = it }
                } catch (t: Throwable) {
                    android.util.Log.e("Shasha", "scan failed", t)
                } finally {
                    lib.scanning.value = false
                    lib.scanStatus.value = ""
                }
            }
        }
    }
}
