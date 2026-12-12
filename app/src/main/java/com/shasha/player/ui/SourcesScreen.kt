package com.shasha.player.ui

import android.content.Intent
import android.net.Uri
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
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Computer
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.Folder
import androidx.compose.material.icons.filled.Link
import androidx.compose.material.icons.filled.Movie
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.SdStorage
import androidx.compose.material.icons.filled.Usb
import androidx.compose.material.icons.filled.VisibilityOff
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.dp
import com.shasha.player.MainActivity
import com.shasha.player.ShashaApp
import com.shasha.player.data.FilenameParser
import com.shasha.player.data.Scanner
import com.shasha.player.data.SmbManager
import com.shasha.player.data.SmbServer
import com.shasha.player.player.PlayerActivity
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.File
import java.util.UUID

@Composable
fun TextInput(
    value: String, onChange: (String) -> Unit, hint: String, modifier: Modifier = Modifier,
    password: Boolean = false, onDone: (() -> Unit)? = null,
) {
    var focused by remember { mutableStateOf(false) }
    BasicTextField(
        value, onChange,
        modifier.onFocusChanged { focused = it.isFocused }
            .background(C.Surface2, RoundedCornerShape(10.dp))
            .border(2.dp, if (focused) C.Accent else C.Surface3, RoundedCornerShape(10.dp))
            .padding(horizontal = 14.dp, vertical = 12.dp),
        textStyle = T.label, singleLine = true, cursorBrush = SolidColor(C.Accent),
        visualTransformation = if (password) PasswordVisualTransformation() else VisualTransformation.None,
        keyboardOptions = KeyboardOptions(imeAction = ImeAction.Done, keyboardType = if (password) KeyboardType.Password else KeyboardType.Text),
        keyboardActions = KeyboardActions(onDone = { onDone?.invoke() }),
        decorationBox = { inner -> if (value.isEmpty()) Text(hint, T.label.copy(color = C.TextFaint)); inner() },
    )
}

@Composable
fun SourcesScreen(nav: Nav) {
    val ctx = LocalContext.current
    val lib = ShashaApp.library
    val db by lib.db.collectAsState()
    val scanning by lib.scanning.collectAsState()
    val status by lib.scanStatus.collectAsState()
    val roots = remember { Scanner.storageRoots(ctx) }
    var showAdd by remember { mutableStateOf<SmbServer?>(null) }
    var url by remember { mutableStateOf("") }
    val first = remember { FocusRequester() }
    LaunchedEffect(Unit) { delay(250); try { first.requestFocus() } catch (_: Exception) {} }

    if (showAdd != null) { SmbForm(showAdd!!) { showAdd = null }; return }

    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(40.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        item {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("المصادر", T.h1)
                Spacer(Modifier.weight(1f))
                PillButton(if (scanning) "جارٍ الفحص…" else "فحص المكتبة الآن", Icons.Filled.Refresh, Modifier.focusRequester(first), primary = true) {
                    (ctx as? androidx.activity.ComponentActivity)?.let { MainActivity.runScan(it) }
                }
            }
            if (scanning) Text(status, T.small.copy(color = C.Accent2))
            Text("الملفات: ${db.files.size} • العناوين المعرّفة: ${db.metas.size}", T.small)
        }
        item { SectionHeader("ذاكرة الجهاز و USB") }
        items(roots) { r ->
            OptionRow(r.label, description = r.path, icon = if (r.removable) Icons.Filled.Usb else Icons.Filled.SdStorage) { nav.go(Screen.Browse("file://" + r.path)) }
        }
        if (db.extraFolders.isNotEmpty()) {
            item { SectionHeader("مجلدات مضافة") }
            items(db.extraFolders) { f -> OptionRow(f, icon = Icons.Filled.Folder) { nav.go(Screen.Browse("file://$f")) } }
        }
        item { SectionHeader("مشاركات الشبكة (SMB / Windows / NAS)") }
        items(db.smbServers) { s ->
            OptionRow(s.name, description = s.rootUrl() + (if (s.user.isNotBlank()) " • ${s.user}" else " • ضيف"), icon = Icons.Filled.Computer,
                onLeft = { showAdd = s }) { nav.go(Screen.Browse(s.rootUrl())) }
        }
        item {
            OptionRow("إضافة جهاز شبكة (كمبيوتر / NAS)", icon = Icons.Filled.Add,
                description = "شغّل الأفلام من مجلد مشارك على الكمبيوتر مباشرة بدون نسخ") {
                showAdd = SmbServer(UUID.randomUUID().toString(), "", "")
            }
        }
        if (db.smbServers.isNotEmpty()) item { Text("اضغط ‹ (يسار) على جهاز لتعديله أو حذفه", T.small) }
        item { SectionHeader("تشغيل رابط مباشر (HTTP / HLS / DASH)") }
        item {
            Row(verticalAlignment = Alignment.CenterVertically) {
                TextInput(url, { url = it }, "https://…/video.m3u8", Modifier.width(560.dp))
                Spacer(Modifier.width(12.dp))
                PillButton("تشغيل", Icons.Filled.Link) {
                    if (url.isNotBlank()) ctx.startActivity(Intent(ctx, PlayerActivity::class.java).setData(Uri.parse(url.trim())))
                }
            }
        }
        if (db.hiddenFolders.isNotEmpty()) {
            item { SectionHeader("مجلدات مخفية") }
            items(db.hiddenFolders) { h ->
                OptionRow(h, icon = Icons.Filled.VisibilityOff, description = "اضغط لإظهاره مجدداً") {
                    lib.update { it.copy(hiddenFolders = it.hiddenFolders - h) }
                }
            }
        }
    }
}

@Composable
private fun SmbForm(initial: SmbServer, onClose: () -> Unit) {
    var name by remember { mutableStateOf(initial.name) }
    var host by remember { mutableStateOf(initial.host) }
    var share by remember { mutableStateOf(initial.share) }
    var path by remember { mutableStateOf(initial.path) }
    var user by remember { mutableStateOf(initial.user) }
    var pass by remember { mutableStateOf(initial.pass) }
    var domain by remember { mutableStateOf(initial.domain) }
    var result by remember { mutableStateOf<String?>(null) }
    val scope = rememberCoroutineScope()
    val exists = ShashaApp.library.db.value.smbServers.any { it.id == initial.id }
    fun server() = SmbServer(initial.id, name.ifBlank { host }, host.trim().removePrefix("smb://").trim('/', '\\'), share.trim('/', '\\'), path.trim('/', '\\'), user.trim(), pass, domain.trim())

    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(40.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        item { Text(if (exists) "تعديل جهاز الشبكة" else "إضافة جهاز شبكة", T.h1) }
        item { Text("على ويندوز: اضغط بزر الفأرة الأيمن على المجلد ← خصائص ← مشاركة. عنوان الجهاز مثل 192.168.1.10", T.small) }
        item { TextInput(host, { host = it }, "عنوان الجهاز (IP أو الاسم) *", Modifier.width(520.dp)) }
        item { TextInput(share, { share = it }, "اسم المجلد المشارك (اتركه فارغاً لعرض الكل)", Modifier.width(520.dp)) }
        item { TextInput(path, { path = it }, "مسار فرعي (اختياري)", Modifier.width(520.dp)) }
        item { TextInput(user, { user = it }, "اسم المستخدم (فارغ = ضيف)", Modifier.width(520.dp)) }
        item { TextInput(pass, { pass = it }, "كلمة المرور", Modifier.width(520.dp), password = true) }
        item { TextInput(domain, { domain = it }, "النطاق / Workgroup (اختياري)", Modifier.width(520.dp)) }
        item { TextInput(name, { name = it }, "اسم للعرض (اختياري)", Modifier.width(520.dp)) }
        item {
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                PillButton("اختبار الاتصال") {
                    result = "جارٍ الاتصال…"
                    scope.launch {
                        val s = server()
                        ShashaApp.library.addSmb(s); SmbManager.resetContexts()
                        result = withContext(Dispatchers.IO) {
                            try {
                                val l = SmbManager.list(s.rootUrl(), s)
                                "✓ نجح الاتصال: " + l.take(8).joinToString("، ") { it.name } + if (l.size > 8) "…" else ""
                            } catch (e: Exception) { "✗ فشل: ${e.message}" }
                        }
                        if (!exists) ShashaApp.library.removeSmb(s.id)
                    }
                }
                PillButton("حفظ", primary = true) {
                    if (host.isNotBlank()) { ShashaApp.library.addSmb(server()); SmbManager.resetContexts(); onClose() }
                }
                if (exists) PillButton("حذف", Icons.Filled.Delete) { ShashaApp.library.removeSmb(initial.id); onClose() }
                PillButton("إلغاء") { onClose() }
            }
        }
        result?.let { item { Text(it, T.body.copy(color = if (it.startsWith("✓")) C.Good else C.Text)) } }
    }
}

private data class E(val uri: String, val name: String, val dir: Boolean, val size: Long)

@Composable
fun BrowseScreen(nav: Nav, path: String) {
    val ctx = LocalContext.current
    var entries by remember(path) { mutableStateOf<List<E>?>(null) }
    var error by remember(path) { mutableStateOf<String?>(null) }
    val first = remember { FocusRequester() }
    LaunchedEffect(path) {
        entries = withContext(Dispatchers.IO) {
            try {
                if (path.startsWith("smb://")) SmbManager.list(path).filter { it.isDir || FilenameParser.isVideo(it.name) }.map { E(it.url, it.name, it.isDir, it.size) }
                else {
                    val d = File(path.removePrefix("file://"))
                    (d.listFiles() ?: throw SecurityException("لا يمكن قراءة هذا المجلد (تحقق من الصلاحيات)"))
                        .filter { !it.name.startsWith(".") && (it.isDirectory || FilenameParser.isVideo(it.name)) }
                        .sortedWith(compareBy({ !it.isDirectory }, { it.name.lowercase() }))
                        .map { E("file://" + it.absolutePath, it.name, it.isDirectory, if (it.isDirectory) 0 else it.length()) }
                }
            } catch (e: Exception) { error = e.message; emptyList() }
        }
        delay(150); try { first.requestFocus() } catch (_: Exception) {}
    }
    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(40.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
        item {
            Text(path.removePrefix("file://"), T.h2)
            Row(Modifier.padding(vertical = 10.dp), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                PillButton("رجوع", modifier = Modifier.focusRequester(first)) { nav.back() }
                if (path.startsWith("file://")) {
                    PillButton("إضافة للمكتبة", Icons.Filled.Add) {
                        ShashaApp.library.addFolder(path.removePrefix("file://"))
                        (ctx as? androidx.activity.ComponentActivity)?.let { MainActivity.runScan(it) }
                    }
                    PillButton("إخفاء من المكتبة", Icons.Filled.VisibilityOff) { ShashaApp.library.hideFolder(path.removePrefix("file://")); nav.back() }
                }
            }
        }
        error?.let { item { Text(it, T.body.copy(color = C.Bad)) } }
        if (entries == null) item { Text("جارٍ التحميل…", T.body) }
        items(entries ?: emptyList()) { e ->
            OptionRow(e.name, icon = if (e.dir) Icons.Filled.Folder else Icons.Filled.Movie, value = if (e.dir) null else formatSize(e.size)) {
                if (e.dir) nav.go(Screen.Browse(if (e.uri.endsWith("/")) e.uri else e.uri + "/"))
                else {
                    val parent = e.uri.substringBeforeLast('/')
                    val f = ShashaApp.library.ensureFile(e.uri, e.name, e.size, parent.removePrefix("file://"))
                    ShashaApp.appScope.launch { ShashaApp.metadata.identifyAll() }
                    PlayerActivity.play(ctx, f.id)
                }
            }
        }
    }
}
