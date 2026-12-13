package com.shasha.player

import android.content.Context
import android.os.Build
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import com.shasha.player.ui.C
import com.shasha.player.ui.PillButton
import com.shasha.player.ui.T
import com.shasha.player.ui.Text
import kotlinx.coroutines.delay
import java.io.File
import java.io.PrintWriter
import java.io.StringWriter

/** Keeps the last crash on disk and shows it on the next start, so problems can be reported with a photo. */
object CrashLog {
    private fun file(ctx: Context) = File(ctx.filesDir, "last_crash.txt")

    fun install(ctx: Context) {
        val app = ctx.applicationContext
        val prev = Thread.getDefaultUncaughtExceptionHandler()
        Thread.setDefaultUncaughtExceptionHandler { t, e ->
            try {
                val sw = StringWriter(); e.printStackTrace(PrintWriter(sw))
                val ver = try { app.packageManager.getPackageInfo(app.packageName, 0).versionName } catch (_: Exception) { "?" }
                file(app).writeText("Shasha $ver • Android ${Build.VERSION.RELEASE} • ${Build.MANUFACTURER} ${Build.MODEL}\nthread: ${t.name}\n\n" + sw.toString().take(6000))
            } catch (_: Throwable) {}
            prev?.uncaughtException(t, e)
        }
    }

    fun read(ctx: Context): String? = file(ctx).takeIf { it.exists() }?.readText()
    fun clear(ctx: Context) { file(ctx).delete() }
}

@Composable
fun CrashReportDialog() {
    val ctx = LocalContext.current
    var text by remember { mutableStateOf(CrashLog.read(ctx)) }
    val t = text ?: return
    val focus = remember { FocusRequester() }
    LaunchedEffect(Unit) { delay(300); try { focus.requestFocus() } catch (_: Exception) {} }
    Box(Modifier.fillMaxSize().background(Color.Black.copy(alpha = 0.75f)), contentAlignment = Alignment.Center) {
        Column(
            Modifier.widthIn(max = 900.dp).padding(30.dp).background(C.Surface, RoundedCornerShape(18.dp)).padding(24.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Text("توقف التطبيق في المرة السابقة", T.h2)
            Text("صوّر هذه الشاشة وأرسلها لإصلاح المشكلة:", T.body)
            Box(Modifier.fillMaxWidth().heightIn(max = 380.dp).background(C.Surface2, RoundedCornerShape(10.dp)).verticalScroll(rememberScrollState()).padding(12.dp)) {
                Text(t, T.small.copy(textDirection = androidx.compose.ui.text.style.TextDirection.Ltr))
            }
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                PillButton("إغلاق", primary = true, modifier = Modifier.focusRequester(focus)) { CrashLog.clear(ctx); text = null }
            }
        }
    }
}
