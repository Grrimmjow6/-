package com.shasha.player.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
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
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material3.Text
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
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import com.shasha.player.BuildConfig
import com.shasha.player.ShashaApp
import com.shasha.player.player.VideoEnhance
import com.shasha.player.subs.StyledSubtitle
import com.shasha.player.subs.SubLook
import com.shasha.player.subs.SubPalette
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

private fun onOff(b: Boolean) = if (b) "تشغيل" else "إيقاف"
private fun cycle(v: Int, n: Int, d: Int) = ((v + d) % n + n) % n

@Composable
private fun KeyField(label: String, value: String, help: String, password: Boolean = false, onSave: (String) -> Unit) {
    var v by remember { mutableStateOf(value) }
    Column(Modifier.padding(vertical = 6.dp)) {
        Text(label, T.label)
        Row(verticalAlignment = Alignment.CenterVertically) {
            TextInput(v, { v = it }, help, Modifier.width(560.dp), password = password, onDone = { onSave(v.trim()) })
            Spacer(Modifier.width(10.dp))
            PillButton(if (v.trim() == value) "✓" else "حفظ") { onSave(v.trim()) }
        }
    }
}

@Composable
fun SettingsScreen(nav: Nav) {
    val p = ShashaApp.prefs
    val ctx = androidx.compose.ui.platform.LocalContext.current
    val first = remember { FocusRequester() }
    var refreshing by remember { mutableStateOf("") }
    LaunchedEffect(Unit) { delay(250); try { first.requestFocus() } catch (_: Exception) {} }
    val langs = listOf("ar" to "العربية", "en" to "الإنجليزية", "fr" to "الفرنسية", "tr" to "التركية", "es" to "الإسبانية", "fa" to "الفارسية", "ur" to "الأردية", "id" to "الإندونيسية")
    fun langName(c: String) = langs.firstOrNull { it.first == c }?.second ?: c

    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(start = 40.dp, end = 40.dp, top = 30.dp, bottom = 80.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
        item { Text("الإعدادات", T.h1) }

        // ------------------------------------------------ subtitles look
        item { SectionHeader("مظهر الترجمة") }
        item {
            Box(Modifier.fillMaxWidth().height(150.dp).background(Brush.linearGradient(listOf(Color(0xFF2B3A4A), Color(0xFF6B4F3A), Color(0xFF1C2A20))), RoundedCornerShape(14.dp)),
                contentAlignment = Alignment.BottomCenter) {
                StyledSubtitle("‏مرحباً، هل أنت مستعد؟\nAre you ready?", SubLook.primary(p), Modifier.padding(bottom = (p.subBottomMargin * 1.2f).dp + 8.dp))
            }
        }
        item { OptionRow("الخط", value = AppFonts.subtitleFonts[p.subFont.coerceIn(0, AppFonts.subtitleFonts.lastIndex)].first, modifier = Modifier.focusRequester(first),
            onLeft = { p.subFont = cycle(p.subFont, AppFonts.subtitleFonts.size, -1) }, onRight = { p.subFont = cycle(p.subFont, AppFonts.subtitleFonts.size, 1) }) }
        item { OptionRow("الحجم", value = "${p.subSize}", onLeft = { p.subSize = (p.subSize - 2).coerceAtLeast(14) }, onRight = { p.subSize = (p.subSize + 2).coerceAtMost(80) }) }
        item { OptionRow("عريض", value = onOff(p.subBold), onClick = { p.subBold = !p.subBold }) }
        item { OptionRow("لون النص", value = SubPalette.colors[p.subColor.coerceIn(0, SubPalette.colors.lastIndex)].first,
            onLeft = { p.subColor = cycle(p.subColor, SubPalette.colors.size, -1) }, onRight = { p.subColor = cycle(p.subColor, SubPalette.colors.size, 1) }) }
        item { OptionRow("سماكة الحدود", value = "${p.subOutlineWidth}", onLeft = { p.subOutlineWidth = (p.subOutlineWidth - 1).coerceAtLeast(0) }, onRight = { p.subOutlineWidth = (p.subOutlineWidth + 1).coerceAtMost(10) }) }
        item { OptionRow("لون الحدود", value = SubPalette.colors[p.subOutlineColor.coerceIn(0, SubPalette.colors.lastIndex)].first,
            onLeft = { p.subOutlineColor = cycle(p.subOutlineColor, SubPalette.colors.size, -1) }, onRight = { p.subOutlineColor = cycle(p.subOutlineColor, SubPalette.colors.size, 1) }) }
        item { OptionRow("ظل", value = onOff(p.subShadow), onClick = { p.subShadow = !p.subShadow }) }
        item { OptionRow("خلفية", value = if (p.subBgOpacity == 0) "بدون" else "${p.subBgOpacity}%", onLeft = { p.subBgOpacity = (p.subBgOpacity - 10).coerceAtLeast(0) }, onRight = { p.subBgOpacity = (p.subBgOpacity + 10).coerceAtMost(100) }) }
        item { OptionRow("الارتفاع عن أسفل الشاشة", value = "${p.subBottomMargin}%", onLeft = { p.subBottomMargin = (p.subBottomMargin - 1).coerceAtLeast(0) }, onRight = { p.subBottomMargin = (p.subBottomMargin + 1).coerceAtMost(60) }) }
        item { OptionRow("إصلاح علامات الترقيم العربية", value = onOff(p.subFixRtl), onClick = { p.subFixRtl = !p.subFixRtl }) }
        item { OptionRow("حذف وصف الأصوات للصم [..] (..)", value = onOff(p.subRemoveHi), onClick = { p.subRemoveHi = !p.subRemoveHi }) }

        // ------------------------------------------------ online subtitles
        item { SectionHeader("الترجمة أونلاين") }
        item { OptionRow("اللغة الأساسية", value = langName(p.subLang1), onLeft = { p.subLang1 = langs[cycle(langs.indexOfFirst { it.first == p.subLang1 }, langs.size, -1)].first }, onRight = { p.subLang1 = langs[cycle(langs.indexOfFirst { it.first == p.subLang1 }, langs.size, 1)].first }) }
        item { OptionRow("اللغة الثانية", value = langName(p.subLang2), onLeft = { p.subLang2 = langs[cycle(langs.indexOfFirst { it.first == p.subLang2 }, langs.size, -1)].first }, onRight = { p.subLang2 = langs[cycle(langs.indexOfFirst { it.first == p.subLang2 }, langs.size, 1)].first }) }
        item { OptionRow("جلب الترجمة تلقائياً عند التشغيل", value = onOff(p.autoFetchSubs), description = "إذا لم توجد ترجمة باللغة الأساسية يتم تحميل الأفضل تلقائياً", onClick = { p.autoFetchSubs = !p.autoFetchSubs }) }
        item { OptionRow("مزامنة تلقائية بعد التحميل", value = onOff(p.autoSyncAfterDownload), description = "تُتخطى إذا كانت الترجمة مطابقة تماماً للملف (hash)", onClick = { p.autoSyncAfterDownload = !p.autoSyncAfterDownload }) }
        item { OptionRow("تفضيل ملفات الترجمة الموجودة بجانب الفيديو", value = onOff(p.preferLocalSubs), onClick = { p.preferLocalSubs = !p.preferLocalSubs }) }
        item { KeyField("مفتاح OpenSubtitles API", p.osApiKey, "من opensubtitles.com ← API consumers (مجاني)") { p.osApiKey = it } }
        item { KeyField("اسم مستخدم OpenSubtitles (لزيادة حد التحميل)", p.osUser, "اختياري") { p.osUser = it } }
        item { KeyField("كلمة مرور OpenSubtitles", p.osPass, "اختياري", password = true) { p.osPass = it } }
        item { KeyField("مفتاح SubDL API", p.subdlKey, "من subdl.com ← panel/api (مجاني، ممتاز للعربي)") { p.subdlKey = it } }

        // ------------------------------------------------ metadata
        item { SectionHeader("الأغلفة ومعلومات الأفلام") }
        item { KeyField("مفتاح TMDB (API Key أو Read Access Token)", p.tmdbKey, "من themoviedb.org ← Settings ← API (مجاني)") { p.tmdbKey = it } }
        item { OptionRow("لغة المعلومات", value = if (p.metaLanguage == "ar") "العربية (مع الإنجليزية عند عدم التوفر)" else "الإنجليزية",
            onClick = { p.metaLanguage = if (p.metaLanguage == "ar") "en" else "ar" }) }
        item { OptionRow("استخدام AniList للأنمي", value = onOff(p.useAniList), onClick = { p.useAniList = !p.useAniList }) }
        item {
            OptionRow("إعادة تحميل كل المعلومات والأغلفة", icon = Icons.Filled.Refresh, value = refreshing.ifBlank { null }) {
                refreshing = "…"
                ShashaApp.appScope.launch { ShashaApp.metadata.refreshAll { refreshing = it }; refreshing = "تم" }
            }
        }

        // ------------------------------------------------ playback
        item { SectionHeader("التشغيل") }
        item {
            val modes = listOf("تلقائي (عتاد + FFmpeg احتياطي)", "تفضيل FFmpeg (برمجي)", "عتاد الجهاز فقط")
            OptionRow("مفكك الترميز", value = modes[p.decoderMode.coerceIn(0, 2)], description = "FFmpeg يشغّل DTS و TrueHD والصيغ النادرة",
                onLeft = { p.decoderMode = cycle(p.decoderMode, 3, -1) }, onRight = { p.decoderMode = cycle(p.decoderMode, 3, 1) })
        }
        item { OptionRow("مطابقة معدل الإطارات (AFR)", value = onOff(p.autoFrameRate), description = "حركة ناعمة بدون تقطيع للأفلام 24p", onClick = { p.autoFrameRate = !p.autoFrameRate }) }
        item { OptionRow("وضع النفق (Tunneling)", value = onOff(p.tunneling), description = "يحسّن تزامن الصوت مع الصورة في بعض التلفزيونات (4K/HDR)", onClick = { p.tunneling = !p.tunneling }) }
        item { OptionRow("استئناف من آخر موضع", value = onOff(p.resumePlayback), onClick = { p.resumePlayback = !p.resumePlayback }) }
        item { OptionRow("تشغيل الحلقة التالية تلقائياً", value = onOff(p.autoplayNext), onClick = { p.autoplayNext = !p.autoplayNext }) }
        item { OptionRow("خطوة التقديم/الترجيع", value = "${p.seekStep} ث", onLeft = { p.seekStep = (p.seekStep - 5).coerceAtLeast(5) }, onRight = { p.seekStep = (p.seekStep + 5).coerceAtMost(60) }) }
        item { OptionRow("مدة «تخطي المقدمة»", value = "${p.skipIntroSec} ث", onLeft = { p.skipIntroSec = (p.skipIntroSec - 5).coerceAtLeast(10) }, onRight = { p.skipIntroSec = (p.skipIntroSec + 5).coerceAtMost(180) }) }
        item {
            val al = listOf("" to "الأصلية", "ar" to "العربية", "en" to "الإنجليزية", "ja" to "اليابانية")
            OptionRow("لغة الصوت المفضلة", value = al.firstOrNull { it.first == p.audioLang }?.second ?: p.audioLang,
                onClick = { p.audioLang = al[cycle(al.indexOfFirst { it.first == p.audioLang }, al.size, 1)].first })
        }
        item { OptionRow("حجم التخزين المؤقت", value = "${p.bufferMb} MB", onLeft = { p.bufferMb = (p.bufferMb - 50).coerceAtLeast(50) }, onRight = { p.bufferMb = (p.bufferMb + 50).coerceAtMost(600) }) }

        // ------------------------------------------------ video / audio defaults
        item { SectionHeader("تحسين الصورة الافتراضي") }
        item {
            OptionRow("الإعداد", value = VideoEnhance.presets[p.enhancePreset.coerceIn(0, VideoEnhance.presets.lastIndex)].name,
                onLeft = { p.enhancePreset = cycle(p.enhancePreset, VideoEnhance.presets.size, -1) }, onRight = { p.enhancePreset = cycle(p.enhancePreset, VideoEnhance.presets.size, 1) })
        }
        item { SectionHeader("الصوت") }
        item { OptionRow("تضخيم الصوت", value = if (p.volumeBoost == 0) "إيقاف" else "+${p.volumeBoost} dB", onLeft = { p.volumeBoost = (p.volumeBoost - 1).coerceAtLeast(0) }, onRight = { p.volumeBoost = (p.volumeBoost + 1).coerceAtMost(15) }) }
        item { OptionRow("الوضع الليلي", value = onOff(p.nightMode), onClick = { p.nightMode = !p.nightMode }) }

        item { SectionHeader("حول") }
        item { Text("شاشة Shasha • الإصدار ${BuildConfig.VERSION_NAME}\nمشغّل فيديو لأندرويد TV: ExoPlayer + FFmpeg • TMDB • AniList • TVmaze • OpenSubtitles • SubDL", T.small) }
    }
}
