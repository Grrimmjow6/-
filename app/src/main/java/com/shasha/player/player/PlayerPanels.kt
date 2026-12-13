@file:OptIn(androidx.media3.common.util.UnstableApi::class)

package com.shasha.player.player

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AutoFixHigh
import androidx.compose.material.icons.filled.CloudDownload
import androidx.compose.material.icons.filled.Folder
import androidx.compose.material.icons.filled.Link
import androidx.compose.material.icons.filled.VideoLibrary
import androidx.compose.material.icons.filled.FormatSize
import androidx.compose.material.icons.filled.Subtitles
import androidx.compose.material.icons.filled.SubtitlesOff
import androidx.compose.material.icons.filled.Sync
import androidx.compose.material.icons.filled.TouchApp
import androidx.compose.material3.CircularProgressIndicator
import com.shasha.player.ui.Text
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
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.unit.dp
import com.shasha.player.ShashaApp
import com.shasha.player.data.FilenameParser
import com.shasha.player.data.SmbManager
import com.shasha.player.subs.SubPalette
import com.shasha.player.ui.AppFonts
import com.shasha.player.ui.C
import com.shasha.player.ui.OptionRow
import com.shasha.player.ui.PillButton
import com.shasha.player.ui.T
import com.shasha.player.ui.formatTime
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.File

private fun onOff(b: Boolean) = if (b) "تشغيل" else "إيقاف"

@Composable
fun PlayerPanels(c: PlayerController, panel: Panel, onPanel: (Panel) -> Unit) {
    val first = remember(panel) { FocusRequester() }
    LaunchedEffect(panel) { delay(120); try { first.requestFocus() } catch (_: Exception) {} }
    val title = when (panel) {
        Panel.SUBS -> "الترجمة"; Panel.STYLE -> "مظهر الترجمة"; Panel.SYNC -> "مزامنة الترجمة"
        Panel.SYNC_LINE -> "اختر السطر الذي يُقال الآن"; Panel.ONLINE -> "ترجمات أونلاين"; Panel.BROWSE -> "اختيار ملف ترجمة"
        Panel.AUDIO -> "الصوت"; Panel.AUDIO_FILE -> "اختيار ملف صوت"; Panel.AUDIO_LIB -> "الصوت من فيديو آخر"; Panel.AUDIO_URL -> "صوت من رابط"; Panel.SPEED -> "سرعة التشغيل"; Panel.VIDEO -> "الصورة والتحسين"; Panel.MORE -> "المزيد"
        Panel.NONE -> ""
    }
    Column(Modifier.fillMaxSize().padding(top = 32.dp, start = 22.dp, end = 22.dp)) {
        Text(title, T.h1)
        Spacer(Modifier.height(12.dp))
        when (panel) {
            Panel.SUBS -> SubsPanel(c, first, onPanel)
            Panel.STYLE -> StylePanel(c, first)
            Panel.SYNC -> SyncPanel(c, first, onPanel)
            Panel.SYNC_LINE -> SyncLinePanel(c, first, onPanel)
            Panel.ONLINE -> OnlinePanel(c, first)
            Panel.BROWSE -> BrowsePanel(c, first, onPanel, audio = false)
            Panel.AUDIO -> AudioPanel(c, first, onPanel)
            Panel.AUDIO_FILE -> BrowsePanel(c, first, onPanel, audio = true)
            Panel.AUDIO_LIB -> AudioLibraryPanel(c, first, onPanel)
            Panel.AUDIO_URL -> AudioUrlPanel(c, first, onPanel)
            Panel.SPEED -> SpeedPanel(c, first)
            Panel.VIDEO -> VideoPanel(c, first)
            Panel.MORE -> MorePanel(c, first, onPanel)
            Panel.NONE -> {}
        }
    }
}

private fun LazyListScope.header(text: String) = item { Text(text, T.small.copy(color = C.Accent2), Modifier.padding(top = 14.dp, bottom = 4.dp, start = 6.dp)) }

@Composable
private fun PanelList(content: LazyListScope.() -> Unit) {
    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(bottom = 40.dp), verticalArrangement = Arrangement.spacedBy(4.dp), content = content)
}

// ---------------------------------------------------------------- SUBS
@Composable
private fun SubsPanel(c: PlayerController, first: FocusRequester, onPanel: (Panel) -> Unit) {
    val scope = c.scope
    var siblings by remember { mutableStateOf<List<Pair<String, String>>>(emptyList()) }
    val downloaded = remember(c.current) {
        c.current?.let { f -> File(ShashaApp.instance.filesDir, "subs/${f.id}").listFiles()?.sortedByDescending { it.lastModified() } } ?: emptyList()
    }
    LaunchedEffect(c.uri) { siblings = withContext(Dispatchers.IO) { com.shasha.player.data.Scanner.siblingSubtitles(c.uri) } }
    var asSecondary by remember { mutableStateOf(false) }

    PanelList {
        item { OptionRow("بحث وتحميل ترجمة أونلاين", icon = Icons.Filled.CloudDownload, modifier = Modifier.focusRequester(first), description = "OpenSubtitles • SubDL — عربي أولاً") { onPanel(Panel.ONLINE) } }
        item { OptionRow("مزامنة الترجمة (تلقائي / يدوي)", icon = Icons.Filled.Sync, value = PlayerController.formatDelay(c.delayMs)) { onPanel(Panel.SYNC) } }
        item { OptionRow("الخط والحجم والمكان والألوان", icon = Icons.Filled.FormatSize) { onPanel(Panel.STYLE) } }
        item { OptionRow("تصفح الملفات لاختيار ترجمة…", icon = Icons.Filled.Folder) { onPanel(Panel.BROWSE) } }
        item {
            OptionRow("وضع الاختيار", value = if (asSecondary) "ترجمة ثانية (مزدوجة)" else "الترجمة الأساسية",
                description = "اختر «ثانية» لعرض ترجمتين معاً (مثلاً عربي + إنجليزي)",
                onLeft = { asSecondary = !asSecondary }, onRight = { asSecondary = !asSecondary })
        }

        header("الحالية")
        item { OptionRow("أساسية: " + (c.primaryName ?: if (c.embeddedSubsOn) "مدمجة في الملف" else "لا يوجد"), icon = Icons.Filled.Subtitles, selected = c.primaryName != null) {} }
        if (c.secondaryName != null) item { OptionRow("ثانية: ${c.secondaryName}", description = "اضغط للإزالة") { c.clearExternal(true) } }
        item { OptionRow("إيقاف الترجمة", icon = Icons.Filled.SubtitlesOff) { c.disableAllSubs() } }

        if (siblings.isNotEmpty()) {
            header("ملفات بجانب الفيديو")
            items(siblings) { (u, n) ->
                OptionRow(n, selected = c.primaryName == n) { scope.launch { c.loadSubtitle(u, n, asSecondary) } }
            }
        }
        if (downloaded.isNotEmpty()) {
            header("تم تحميلها سابقاً")
            items(downloaded) { f ->
                OptionRow(f.name, selected = c.primaryName == f.name) { scope.launch { c.loadSubtitle("file://" + f.absolutePath, f.name, asSecondary) } }
            }
        }
        val emb = c.embeddedTextOptions()
        if (emb.isNotEmpty()) {
            header("ترجمات مدمجة في الملف")
            items(emb) { o -> OptionRow(o.label, description = o.detail, selected = o.selected) { o.select() } }
        }
    }
}

// ---------------------------------------------------------------- BROWSE
@Composable
private fun BrowsePanel(c: PlayerController, first: FocusRequester, onPanel: (Panel) -> Unit, audio: Boolean) {
    fun wanted(name: String) = if (audio) FilenameParser.isAudio(name) || FilenameParser.isVideo(name) else FilenameParser.isSubtitle(name)
    val startDir = remember(c.uri) { c.uri.substringBeforeLast('/') + "/" }
    var dir by remember { mutableStateOf(startDir) }
    var entries by remember { mutableStateOf<List<Triple<String, String, Boolean>>>(emptyList()) }
    LaunchedEffect(dir) {
        entries = withContext(Dispatchers.IO) {
            try {
                if (dir.startsWith("smb://")) SmbManager.list(dir).filter { it.isDir || wanted(it.name) }.map { Triple(it.url, it.name, it.isDir) }
                else File(dir.removePrefix("file://")).listFiles()?.filter { !it.name.startsWith(".") && (it.isDirectory || wanted(it.name)) }
                    ?.sortedWith(compareBy({ !it.isDirectory }, { it.name.lowercase() }))
                    ?.map { Triple("file://" + it.absolutePath + if (it.isDirectory) "/" else "", it.name, it.isDirectory) } ?: emptyList()
            } catch (e: Exception) { emptyList() }
        }
    }
    PanelList {
        item { Text(dir.removePrefix("file://"), T.small, maxLines = 2) }
        item {
            OptionRow("⬆ المجلد الأعلى", modifier = Modifier.focusRequester(first)) {
                val trimmed = dir.trimEnd('/')
                val parent = trimmed.substringBeforeLast('/', trimmed)
                if (parent.length > "smb://".length && parent != "file:/" && parent != "file:") dir = "$parent/"
            }
        }
        items(entries) { (u, n, isDir) ->
            OptionRow(if (isDir) "📁 $n" else n) {
                if (isDir) dir = if (u.endsWith("/")) u else "$u/"
                else if (audio) { if (u != c.uri) { c.setExternalAudio(u, n); onPanel(Panel.AUDIO) } }
                else c.scope.launch { if (c.loadSubtitle(u, n, false)) onPanel(Panel.SUBS) }
            }
        }
        if (entries.isEmpty()) item { Text(if (audio) "لا توجد ملفات صوت أو فيديو هنا" else "لا توجد ملفات ترجمة هنا", T.body) }
    }
}

// ---------------------------------------------------------------- ONLINE
@Composable
private fun OnlinePanel(c: PlayerController, first: FocusRequester) {
    val p = c.prefs
    var langMode by remember { mutableStateOf(0) } // 0 = lang1, 1 = lang1+lang2, 2 = lang2
    var query by remember { mutableStateOf("") }
    val langs = when (langMode) { 0 -> listOf(p.subLang1); 1 -> listOf(p.subLang1, p.subLang2); else -> listOf(p.subLang2) }
    LaunchedEffect(Unit) { if (c.onlineResults == null && !c.onlineLoading) c.searchOnline(langs) }
    PanelList {
        item {
            OptionRow("اللغة", value = langs.joinToString(" + ") { it.uppercase() }, modifier = Modifier.focusRequester(first),
                onLeft = { langMode = (langMode + 2) % 3 }, onRight = { langMode = (langMode + 1) % 3 })
        }
        item {
            var focused by remember { mutableStateOf(false) }
            Row(Modifier.fillMaxWidth().padding(vertical = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                BasicTextField(
                    query, { query = it },
                    Modifier.weight(1f).onFocusChanged { focused = it.isFocused }
                        .background(C.Surface2, RoundedCornerShape(10.dp))
                        .border(2.dp, if (focused) C.Accent else C.Surface3, RoundedCornerShape(10.dp))
                        .padding(horizontal = 14.dp, vertical = 12.dp),
                    textStyle = T.label, singleLine = true, cursorBrush = SolidColor(C.Accent),
                    keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
                    keyboardActions = KeyboardActions(onSearch = { c.searchOnline(langs, query) }),
                    decorationBox = { inner -> if (query.isEmpty()) Text("اسم مخصص (اختياري)…", T.label.copy(color = C.TextFaint)); inner() },
                )
                Spacer(Modifier.width(8.dp))
                PillButton("بحث", primary = true) { c.searchOnline(langs, query) }
            }
        }
        if (c.onlineLoading) item { Row(Modifier.padding(16.dp), verticalAlignment = Alignment.CenterVertically) { CircularProgressIndicator(color = C.Accent); Spacer(Modifier.width(12.dp)); Text("جاري البحث…", T.body) } }
        c.onlineError?.let { e -> item { Text(e, T.body.copy(color = C.Bad), Modifier.padding(8.dp)) } }
        val res = c.onlineResults.orEmpty()
        if (res.isNotEmpty()) item { Text("اضغط للتحميل كترجمة أساسية • اضغط مطولاً للتحميل كترجمة ثانية", T.small, Modifier.padding(6.dp)) }
        items(res) { s ->
            val tags = listOfNotNull(
                s.language.uppercase(), s.provider,
                if (s.downloads > 0) "⬇${s.downloads}" else null,
                if (s.hashMatch) "✓ مطابقة تامة للملف" else null,
                if (s.hearingImpaired) "HI" else null,
                if (s.machine) "ترجمة آلية" else null,
            ).joinToString(" • ")
            com.shasha.player.ui.Focusable(
                Modifier.fillMaxWidth(), shape = RoundedCornerShape(10.dp), focusedScale = 1.02f,
                onLongClick = { c.downloadOnline(s, secondary = true, thenSync = false) },
                onClick = { c.downloadOnline(s) },
            ) { focused ->
                Column(Modifier.fillMaxWidth().background(if (focused) C.Accent else C.Surface2).padding(12.dp)) {
                    Text(s.release.ifBlank { "بدون اسم" }, T.label.copy(color = if (focused) androidx.compose.ui.graphics.Color.Black else C.Text), maxLines = 2)
                    Text(tags, T.small.copy(color = if (focused) androidx.compose.ui.graphics.Color.Black.copy(alpha = 0.7f) else if (s.hashMatch) C.Good else C.TextDim))
                }
            }
        }
    }
}

// ---------------------------------------------------------------- SYNC
@Composable
private fun SyncPanel(c: PlayerController, first: FocusRequester, onPanel: (Panel) -> Unit) {
    PanelList {
        item {
            Column(Modifier.fillMaxWidth().background(C.Surface2, RoundedCornerShape(12.dp)).padding(14.dp)) {
                Text("التأخير الحالي: " + PlayerController.formatDelay(c.delayMs), T.bodyStrong)
                if (c.ratio != 1.0) Text("تصحيح السرعة: ×%.5f".format(c.ratio), T.small)
                Text(if (c.primaryName == null) "المزامنة تعمل على الترجمات الخارجية والمحمّلة" else c.primaryName!!, T.small, maxLines = 1)
            }
        }
        header("تلقائي")
        item {
            OptionRow("مزامنة تلقائية (سريعة ~15 ث)", icon = Icons.Filled.AutoFixHigh, modifier = Modifier.focusRequester(first),
                description = "يحلل حوار الفيلم ويطابقه مع توقيت الترجمة، ويصلح فرق السرعة 23.976/25") { c.autoSync(false) }
        }
        item { OptionRow("مزامنة تلقائية (دقيقة)", icon = Icons.Filled.AutoFixHigh, description = "تحليل أطول لنتيجة أدق") { c.autoSync(true) } }
        if (c.secondaryName != null) item {
            OptionRow("مزامنة مع الترجمة الثانية", description = "إذا كانت الترجمة الإنجليزية مضبوطة، تُستخدم كمرجع") { c.syncToSecondary() }
        }
        if (c.syncProgress != null) item { OptionRow("إلغاء المزامنة الجارية") { c.cancelSync() } }
        header("يدوي")
        item { OptionRow("سطر يُقال الآن ← اضبط عليه", icon = Icons.Filled.TouchApp, description = "اختر الجملة التي تسمعها الآن وسيُحسب الفرق تلقائياً") { onPanel(Panel.SYNC_LINE) } }
        item { OptionRow("تعديل دقيق (±0.1 ث)", value = PlayerController.formatDelay(c.delayMs), onLeft = { c.adjustDelay(-100) }, onRight = { c.adjustDelay(100) }) }
        item { OptionRow("تعديل كبير (±1 ث)", value = PlayerController.formatDelay(c.delayMs), onLeft = { c.adjustDelay(-1000) }, onRight = { c.adjustDelay(1000) }) }
        item { OptionRow("تعديل كبير جداً (±10 ث)", value = PlayerController.formatDelay(c.delayMs), onLeft = { c.adjustDelay(-10_000) }, onRight = { c.adjustDelay(10_000) }) }
        item { OptionRow("إعادة الضبط إلى الأصل") { c.setSync(0, 1.0); c.showToast("تمت إعادة الضبط") } }
        item { Text("تلميح: + يعني تأخير ظهور الترجمة، − يعني تقديمها", T.small, Modifier.padding(8.dp)) }
    }
}

@Composable
private fun SyncLinePanel(c: PlayerController, first: FocusRequester, onPanel: (Panel) -> Unit) {
    val lines = remember { c.linesAroundNow() }
    PanelList {
        item { Text("الآن ${formatTime(c.position)} — اختر الجملة التي يقولها الممثل الآن", T.small) }
        items(lines.withIndex().toList()) { (i, cue) ->
            OptionRow(cue.text.replace("\n", " "), value = formatTime(cue.start), modifier = if (i == lines.size / 2) Modifier.focusRequester(first) else Modifier) {
                c.syncToLine(cue); onPanel(Panel.SYNC)
            }
        }
        if (lines.isEmpty()) item { Text("لا توجد ترجمة خارجية محمّلة", T.body, Modifier.focusRequester(first)) }
    }
}

// ---------------------------------------------------------------- STYLE
@Composable
private fun StylePanel(c: PlayerController, first: FocusRequester) {
    val p = c.prefs
    val fonts = AppFonts.subtitleFonts
    val colors = SubPalette.colors
    fun cycle(v: Int, n: Int, d: Int) = ((v + d) % n + n) % n
    PanelList {
        item { OptionRow("الخط", value = fonts[p.subFont.coerceIn(0, fonts.lastIndex)].first, modifier = Modifier.focusRequester(first),
            onLeft = { p.subFont = cycle(p.subFont, fonts.size, -1) }, onRight = { p.subFont = cycle(p.subFont, fonts.size, 1) }) }
        item { OptionRow("الحجم", value = "${p.subSize}", onLeft = { p.subSize = (p.subSize - 2).coerceAtLeast(14) }, onRight = { p.subSize = (p.subSize + 2).coerceAtMost(80) }) }
        item { OptionRow("عريض", value = onOff(p.subBold), onClick = { p.subBold = !p.subBold }) }
        item { OptionRow("لون النص", value = colors[p.subColor.coerceIn(0, colors.lastIndex)].first,
            onLeft = { p.subColor = cycle(p.subColor, colors.size, -1) }, onRight = { p.subColor = cycle(p.subColor, colors.size, 1) }) }
        item { OptionRow("سماكة الحدود", value = "${p.subOutlineWidth}", onLeft = { p.subOutlineWidth = (p.subOutlineWidth - 1).coerceAtLeast(0) }, onRight = { p.subOutlineWidth = (p.subOutlineWidth + 1).coerceAtMost(10) }) }
        item { OptionRow("لون الحدود", value = colors[p.subOutlineColor.coerceIn(0, colors.lastIndex)].first,
            onLeft = { p.subOutlineColor = cycle(p.subOutlineColor, colors.size, -1) }, onRight = { p.subOutlineColor = cycle(p.subOutlineColor, colors.size, 1) }) }
        item { OptionRow("ظل", value = onOff(p.subShadow), onClick = { p.subShadow = !p.subShadow }) }
        item { OptionRow("خلفية النص", value = if (p.subBgOpacity == 0) "بدون" else "${p.subBgOpacity}%",
            onLeft = { p.subBgOpacity = (p.subBgOpacity - 10).coerceAtLeast(0) }, onRight = { p.subBgOpacity = (p.subBgOpacity + 10).coerceAtMost(100) }) }
        item { OptionRow("الارتفاع عن الأسفل", value = "${p.subBottomMargin}%", onLeft = { p.subBottomMargin = (p.subBottomMargin - 1).coerceAtLeast(0) }, onRight = { p.subBottomMargin = (p.subBottomMargin + 1).coerceAtMost(60) }) }
        item { OptionRow("تباعد الأسطر", value = "${p.subLineSpacing}%", onLeft = { p.subLineSpacing = (p.subLineSpacing - 5).coerceAtLeast(90) }, onRight = { p.subLineSpacing = (p.subLineSpacing + 5).coerceAtMost(200) }) }
        header("الترجمة الثانية")
        item { OptionRow("حجم الثانية", value = "${p.subSecondarySize}", onLeft = { p.subSecondarySize = (p.subSecondarySize - 2).coerceAtLeast(12) }, onRight = { p.subSecondarySize = (p.subSecondarySize + 2).coerceAtMost(70) }) }
        item { OptionRow("مكان الثانية", value = if (p.subSecondaryTop) "أعلى الشاشة" else "فوق الأساسية", onClick = { p.subSecondaryTop = !p.subSecondaryTop }) }
        header("العربية")
        item { OptionRow("إصلاح اتجاه النص وعلامات الترقيم", value = onOff(p.subFixRtl), description = "يصلح النقطة وعلامة الاستفهام في المكان الخطأ", onClick = { p.subFixRtl = !p.subFixRtl; c.reloadSubtitles() }) }
        item {
            val encs = listOf("auto", "windows-1256", "utf-8", "iso-8859-6", "utf-16le")
            val names = mapOf("auto" to "تلقائي", "windows-1256" to "Windows-1256 (عربي)", "utf-8" to "UTF-8", "iso-8859-6" to "ISO-8859-6", "utf-16le" to "UTF-16")
            OptionRow("ترميز الملف", value = names[p.subEncoding] ?: p.subEncoding, description = "إذا ظهرت رموز غريبة بدل الحروف العربية غيّر الترميز",
                onLeft = { p.subEncoding = encs[cycle(encs.indexOf(p.subEncoding).coerceAtLeast(0), encs.size, -1)]; c.reloadSubtitles() },
                onRight = { p.subEncoding = encs[cycle(encs.indexOf(p.subEncoding).coerceAtLeast(0), encs.size, 1)]; c.reloadSubtitles() })
        }
        item { OptionRow("حذف وصف الأصوات [موسيقى] (تنهد)", value = onOff(p.subRemoveHi), onClick = { p.subRemoveHi = !p.subRemoveHi; c.reloadSubtitles() }) }
    }
}

// ---------------------------------------------------------------- AUDIO
@Composable
private fun AudioPanel(c: PlayerController, first: FocusRequester, onPanel: (Panel) -> Unit) {
    val p = c.prefs
    PanelList {
        val opts = c.audioOptions()
        items(opts.withIndex().toList()) { (i, o) ->
            OptionRow(o.label, description = o.detail, selected = o.selected, modifier = if (i == 0) Modifier.focusRequester(first) else Modifier) { o.select() }
        }
        if (opts.isEmpty()) item { Text("لا توجد مسارات صوت", T.body, Modifier.focusRequester(first)) }

        header("صوت من مصدر آخر (لغة أصلية / دبلجة)")
        item { OptionRow("من ملف (USB / الشبكة)…", icon = Icons.Filled.Folder, description = "ملف صوت (MKA, AC3, AAC, MP3…) أو فيديو آخر لنفس الفيلم بلغة مختلفة") { onPanel(Panel.AUDIO_FILE) } }
        item { OptionRow("من فيديو آخر في المكتبة…", icon = Icons.Filled.VideoLibrary, description = "مثلاً نسخة 720p بالصوت الأصلي مع صورة نسخة 4K") { onPanel(Panel.AUDIO_LIB) } }
        item { OptionRow("من رابط إنترنت…", icon = Icons.Filled.Link, description = "رابط مباشر لملف صوت أو فيديو (http / https)") { onPanel(Panel.AUDIO_URL) } }
        c.externalAudio?.let { ext ->
            item { OptionRow("مزامنة الصوت تلقائياً", icon = Icons.Filled.AutoFixHigh, description = "يقارن الصوت الجديد بصوت الفيديو الأصلي ويضبط التأخير (حتى ±90 ثانية)") { c.autoSyncAudio() } }
            item { OptionRow("إزالة الصوت الخارجي", value = ext.substringAfterLast('/').take(40), onClick = { c.setExternalAudio(null) }) }
        }

        header("توقيت الصوت مع الصورة")
        item { OptionRow("تأخير الصوت", value = PlayerController.formatDelay(c.audioDelayMs), description = "يمين = الصوت يتأخر • يسار = الصوت يتقدم (خطوة 50ms)",
            onLeft = { c.adjustAudioDelay(-50) }, onRight = { c.adjustAudioDelay(50) }) }
        item { OptionRow("تأخير الصوت (خطوة كبيرة)", value = PlayerController.formatDelay(c.audioDelayMs),
            onLeft = { c.adjustAudioDelay(-1000) }, onRight = { c.adjustAudioDelay(1000) }) }
        if (c.audioDelayMs != 0L) item { OptionRow("إعادة التأخير إلى صفر", onClick = { c.setAudioDelay(0) }) }

        header("تحسين الصوت")
        item { OptionRow("تضخيم الصوت", value = if (p.volumeBoost == 0) "إيقاف" else "+${p.volumeBoost} dB",
            onLeft = { p.volumeBoost = (p.volumeBoost - 1).coerceAtLeast(0); c.applyAudioFx() }, onRight = { p.volumeBoost = (p.volumeBoost + 1).coerceAtMost(15); c.applyAudioFx() }) }
        item { OptionRow("الوضع الليلي", value = onOff(p.nightMode), description = "يخفض الانفجارات ويرفع الحوار الهادئ",
            onClick = { p.nightMode = !p.nightMode; c.applyAudioFx() }) }
        c.audioFormat?.let { f -> item { Text("الحالي: ${c.codecLabel(f.sampleMimeType)} • ${f.channelCount}ch • ${f.sampleRate}Hz • ${c.audioDecoder}", T.small, Modifier.padding(8.dp)) } }
    }
}

@Composable
private fun AudioLibraryPanel(c: PlayerController, first: FocusRequester, onPanel: (Panel) -> Unit) {
    val lib = ShashaApp.library
    val cur = c.current
    val files = remember(cur?.id) {
        lib.db.value.files.filter { it.id != cur?.id }
            .sortedWith(compareBy({ if (cur?.metaKey != null && it.metaKey == cur.metaKey) 0 else if (FilenameParser.normalize(it.parsed.title) == FilenameParser.normalize(cur?.parsed?.title ?: "")) 1 else 2 }, { it.name.lowercase() }))
            .take(400)
    }
    PanelList {
        item { Text("الأفضل: نسخة من نفس الفيلم بنفس السرعة (نفس عدد الإطارات). الملفات المطابقة للفيلم تظهر أولاً.", T.small, Modifier.padding(bottom = 6.dp)) }
        items(files.withIndex().toList()) { (i, f) ->
            OptionRow(f.name, description = f.folder.substringAfterLast('/').take(50), modifier = if (i == 0) Modifier.focusRequester(first) else Modifier) {
                c.setExternalAudio(f.uri, f.name); onPanel(Panel.AUDIO)
            }
        }
        if (files.isEmpty()) item { Text("لا توجد فيديوهات أخرى في المكتبة", T.body, Modifier.focusRequester(first)) }
    }
}

@Composable
private fun AudioUrlPanel(c: PlayerController, first: FocusRequester, onPanel: (Panel) -> Unit) {
    var url by remember { mutableStateOf("") }
    fun go() { val u = url.trim(); if (u.startsWith("http://") || u.startsWith("https://") || u.startsWith("smb://")) { c.setExternalAudio(u, u.substringAfterLast('/').substringBefore('?')); onPanel(Panel.AUDIO) } else c.showToast("الرابط يجب أن يبدأ بـ http أو https") }
    PanelList {
        item {
            var focused by remember { mutableStateOf(false) }
            BasicTextField(
                url, { url = it },
                Modifier.fillMaxWidth().focusRequester(first).onFocusChanged { focused = it.isFocused }
                    .background(C.Surface2, RoundedCornerShape(10.dp))
                    .border(2.dp, if (focused) C.Accent else C.Surface3, RoundedCornerShape(10.dp))
                    .padding(horizontal = 14.dp, vertical = 12.dp),
                textStyle = T.label, singleLine = true, cursorBrush = SolidColor(C.Accent),
                keyboardOptions = KeyboardOptions(imeAction = ImeAction.Go),
                keyboardActions = KeyboardActions(onGo = { go() }),
                decorationBox = { inner -> if (url.isEmpty()) Text("https://…/audio.mka", T.label.copy(color = C.TextFaint)); inner() },
            )
        }
        item { Spacer(Modifier.height(8.dp)); PillButton("استخدام هذا الصوت", primary = true) { go() } }
        item { Text("يعمل مع أي رابط مباشر لملف صوت أو فيديو. يُشغَّل الصوت مباشرة من الرابط بدون تحميل كامل.", T.small, Modifier.padding(top = 10.dp)) }
    }
}

@Composable
private fun SpeedPanel(c: PlayerController, first: FocusRequester) {
    val speeds = listOf(0.5f, 0.75f, 0.9f, 1f, 1.1f, 1.25f, 1.5f, 1.75f, 2f)
    PanelList {
        items(speeds) { s ->
            OptionRow(if (s == 1f) "عادي" else "×$s", selected = c.speed == s, modifier = if (s == c.speed) Modifier.focusRequester(first) else Modifier) { c.changeSpeed(s) }
        }
    }
}

// ---------------------------------------------------------------- VIDEO
@Composable
private fun VideoPanel(c: PlayerController, first: FocusRequester) {
    val p = c.prefs
    val zooms = listOf("ملاءمة الشاشة", "تمديد", "تكبير (قص الحواف السوداء)")
    PanelList {
        item { OptionRow("وضع العرض", value = zooms[c.zoomMode.coerceIn(0, 2)], modifier = Modifier.focusRequester(first),
            onLeft = { c.setZoom((c.zoomMode + 2) % 3) }, onRight = { c.setZoom((c.zoomMode + 1) % 3) }) }
        item { OptionRow("تكبير يدوي", value = "${(c.zoomScale * 100).toInt()}%",
            onLeft = { c.zoomScale = (c.zoomScale - 0.05f).coerceAtLeast(0.7f) }, onRight = { c.zoomScale = (c.zoomScale + 0.05f).coerceAtMost(1.6f) }) }
        header("تحسين الصورة (GPU)")
        items(VideoEnhance.presets.withIndex().toList()) { (i, pr) ->
            OptionRow(pr.name, selected = p.enhancePreset == i) { p.enhancePreset = i; c.applyEnhancement() }
        }
        if (p.enhancePreset == VideoEnhance.presets.lastIndex) {
            header("إعدادات مخصصة")
            item { OptionRow("الحدة / الوضوح", value = "${p.sharpness}", onLeft = { p.sharpness = (p.sharpness - 10).coerceAtLeast(0); c.applyEnhancementSoon() }, onRight = { p.sharpness = (p.sharpness + 10).coerceAtMost(100); c.applyEnhancementSoon() }) }
            item { OptionRow("السطوع", value = "${p.brightness}", onLeft = { p.brightness = (p.brightness - 2).coerceAtLeast(-50); c.applyEnhancementSoon() }, onRight = { p.brightness = (p.brightness + 2).coerceAtMost(50); c.applyEnhancementSoon() }) }
            item { OptionRow("التباين", value = "${p.contrast}", onLeft = { p.contrast = (p.contrast - 2).coerceAtLeast(-50); c.applyEnhancementSoon() }, onRight = { p.contrast = (p.contrast + 2).coerceAtMost(50); c.applyEnhancementSoon() }) }
            item { OptionRow("تشبع الألوان", value = "${p.saturation}", onLeft = { p.saturation = (p.saturation - 4).coerceAtLeast(-50); c.applyEnhancementSoon() }, onRight = { p.saturation = (p.saturation + 4).coerceAtMost(50); c.applyEnhancementSoon() }) }
            item { OptionRow("إزالة التدرجات (Deband)", value = onOff(p.deband), onClick = { p.deband = !p.deband; c.applyEnhancementSoon() }) }
            item { OptionRow("رفع الدقة", value = when (p.upscale) { 1 -> "1080p"; 2 -> "4K (2160p)"; else -> "إيقاف" },
                description = "4K تجريبي: يحتاج شاشة 4K، ويرجع تلقائياً لو التلفزيون ما لحق",
                onClick = { p.upscale = (p.upscale + 1) % 3; c.applyEnhancementSoon() }) }
        }
        item {
            val h = c.videoSize.height
            val note = when {
                c.enhanceActive && c.upscaled4k -> "✓ يعمل الآن: الصورة مرفوعة إلى 4K (2160p)."
                c.enhanceActive -> "✓ التحسين يعمل الآن على هذا الفيديو."
                p.enhancePreset == 0 -> "التحسين متوقف — التشغيل مباشر بجودته الأصلية."
                (p.upscale == 2 || p.enhancePreset == 7) && VideoEnhance.displayHeight < 2000 -> "شاشتك ليست 4K، لذلك يُرفع الفيديو إلى 1080p بدلاً من 4K."
                h > 1088 -> "هذا الفيديو 4K: التحسين يتوقف تلقائياً لأن معالج التلفزيون يتولى الصورة وأثقل من أن يُعالج بدون تقطيع."
                else -> "التحسين غير مفعّل لهذا الفيديو (HDR أو غير مدعوم على هذا الجهاز)."
            }
            Text(note, T.small, Modifier.padding(8.dp))
        }
        header("الإطارات")
        item { OptionRow("مطابقة معدل الإطارات (AFR)", value = onOff(p.autoFrameRate), description = "يغيّر تردد الشاشة ليطابق الفيلم (24/25/30) لحركة ناعمة بلا تقطيع",
            onClick = { p.autoFrameRate = !p.autoFrameRate }) }
    }
}

// ---------------------------------------------------------------- MORE
@Composable
private fun MorePanel(c: PlayerController, first: FocusRequester, onPanel: (Panel) -> Unit) {
    val sleepOpts = listOf(0, 15, 30, 45, 60, 90, 120)
    PanelList {
        item {
            val cur = when { c.sleepEndOfFile -> "نهاية الحلقة"; c.sleepAtMs > 0 -> "بعد ${((c.sleepAtMs - System.currentTimeMillis()) / 60000).coerceAtLeast(0)} د"; else -> "إيقاف" }
            OptionRow("مؤقت النوم", value = cur, modifier = Modifier.focusRequester(first), onClick = {
                val idx = if (c.sleepEndOfFile) sleepOpts.size else if (c.sleepAtMs > 0) sleepOpts.indexOfFirst { it * 60000L >= c.sleepAtMs - System.currentTimeMillis() }.coerceAtLeast(0) else 0
                val nextIdx = (idx + 1) % (sleepOpts.size + 1)
                c.sleepEndOfFile = nextIdx == sleepOpts.size
                c.sleepAtMs = if (nextIdx in 1 until sleepOpts.size) System.currentTimeMillis() + sleepOpts[nextIdx] * 60_000L else 0L
            })
        }
        if (c.hasNext) item { OptionRow("الحلقة التالية") { c.playNext() } }
        if (c.hasPrev) item { OptionRow("الحلقة السابقة") { c.playPrev() } }
        item { OptionRow("وضع علامة «تمت المشاهدة»") { c.current?.let { ShashaApp.library.markWatched(it.id, true) }; c.showToast("تم") } }
        header("معلومات تقنية")
        item {
            val v = c.videoFormat; val a = c.audioFormat
            val lines = buildList {
                add("الملف: ${c.current?.name ?: c.uri.substringAfterLast('/')}")
                if (v != null) {
                    add("الفيديو: ${c.codecLabel(v.sampleMimeType)} ${v.width}×${v.height}" + (if (v.frameRate > 0) " @ %.3f fps".format(v.frameRate) else ""))
                    if (v.bitrate > 0) add("معدل البت: ${v.bitrate / 1000} kbps")
                    v.colorInfo?.let { ci -> if (ci.colorTransfer == androidx.media3.common.C.COLOR_TRANSFER_ST2084) add("HDR10 / PQ") else if (ci.colorTransfer == androidx.media3.common.C.COLOR_TRANSFER_HLG) add("HLG") }
                }
                add("مفكك الفيديو: ${c.videoDecoder.ifBlank { "-" }}")
                if (a != null) add("الصوت: ${c.codecLabel(a.sampleMimeType)} • ${a.channelCount}ch • ${a.sampleRate}Hz")
                add("مفكك الصوت: ${c.audioDecoder.ifBlank { "-" }}")
                add("إطارات مفقودة: ${c.droppedFrames}")
                add("المخزن المؤقت: ${(c.buffered - c.position).coerceAtLeast(0) / 1000} ث")
            }
            Column(Modifier.fillMaxWidth().background(C.Surface2, RoundedCornerShape(12.dp)).padding(14.dp)) { lines.forEach { Text(it, T.small.copy(color = C.Text)) } }
        }
    }
}
