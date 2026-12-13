package com.shasha.player.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Edit
import androidx.compose.material.icons.filled.Favorite
import androidx.compose.material.icons.filled.FavoriteBorder
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.Replay
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil3.compose.AsyncImage
import com.shasha.player.ShashaApp
import com.shasha.player.data.VideoFile
import com.shasha.player.player.PlayerActivity
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

@Composable
fun DetailsScreen(nav: Nav, key: String) {
    val lib = ShashaApp.library
    val titles by lib.titles.collectAsState()
    val db by lib.db.collectAsState()
    val ctx = LocalContext.current
    val t = titles.firstOrNull { it.key == key } ?: run { Text("غير موجود", T.h1, Modifier.padding(60.dp)); return }
    val m = t.meta
    val playFocus = remember { FocusRequester() }
    val listState = androidx.compose.foundation.lazy.rememberLazyListState()
    val scope = androidx.compose.runtime.rememberCoroutineScope()
    // the header (poster, overview, rating) must stay fully visible while its buttons have focus
    val keepTop: () -> Unit = { scope.launch { delay(30); listState.animateScrollToItem(0) } }
    LaunchedEffect(key) {
        delay(250); try { playFocus.requestFocus() } catch (_: Exception) {}
        delay(60); listState.scrollToItem(0)
        if (t.isShow && m != null && m.episodes.isEmpty()) ShashaApp.metadata.loadEpisodesFor(m.key)
    }

    // which file to resume
    val resumeFile: VideoFile = remember(db.watch, t) {
        if (!t.isShow) t.files.first()
        else t.files.filter { db.watch[it.id]?.let { w -> !w.finished && w.positionMs > 30_000 } == true }.maxByOrNull { db.watch[it.id]!!.updatedAt }
            ?: t.files.firstOrNull { db.watch[it.id]?.finished != true } ?: t.files.first()
    }
    val resumeW = db.watch[resumeFile.id]
    val seasons = t.files.map { it.season ?: 1 }.distinct().sorted()
    var season by remember(key) { mutableIntStateOf(resumeFile.season ?: seasons.firstOrNull() ?: 1) }

    Box(Modifier.fillMaxSize().background(C.Bg)) {
        val bg = m?.backdrop ?: m?.poster
        if (bg != null) AsyncImage(bg, null, Modifier.fillMaxWidth().aspectRatio(16f / 9f), contentScale = ContentScale.Crop)
        Box(Modifier.fillMaxSize().background(Brush.horizontalGradient(listOf(C.Bg.copy(alpha = 0.25f), C.Bg.copy(alpha = 0.97f)), startX = 200f)))
        Box(Modifier.fillMaxSize().background(Brush.verticalGradient(listOf(Color.Transparent, C.Bg), startY = 500f)))

        LazyColumn(Modifier.fillMaxSize(), state = listState, contentPadding = PaddingValues(start = 60.dp, end = 60.dp, top = 50.dp, bottom = 60.dp)) {
            item {
                Row {
                    Box(Modifier.width(230.dp).aspectRatio(2f / 3f).clip(RoundedCornerShape(14.dp)).background(C.Surface2)) {
                        if (m?.poster != null) AsyncImage(m.poster, null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
                        else Text(t.displayTitle, T.h2, Modifier.align(Alignment.Center).padding(12.dp), textAlign = TextAlign.Center)
                    }
                    Spacer(Modifier.width(36.dp))
                    Column(Modifier.weight(1f)) {
                        Text(t.displayTitle, T.hero, maxLines = 2, overflow = TextOverflow.Ellipsis)
                        if (m != null && m.originalTitle.isNotBlank() && m.originalTitle != m.title) Text(m.originalTitle, T.body)
                        Spacer(Modifier.height(10.dp))
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                            t.year?.let { Chip("$it") }
                            m?.certification?.takeIf { it.isNotBlank() }?.let { Chip(it) }
                            m?.rating?.takeIf { it > 0 }?.let { Chip("★ %.1f".format(it), color = C.Accent, textColor = Color.Black) }
                            formatRuntime(m?.runtime)?.let { Chip(it) }
                            val p = t.files.first().parsed
                            p.resolution?.let { Chip(if (it == "2160p") "4K UHD" else it) }
                            p.hdr?.let { Chip(it) }
                            if (t.isShow) Chip("${t.files.size} حلقة")
                            m?.source?.takeIf { it.isNotBlank() }?.let { Chip(it, color = Color.White.copy(alpha = 0.06f), textColor = C.TextFaint) }
                        }
                        if (!m?.genres.isNullOrEmpty()) Text(m!!.genres.joinToString(" • "), T.bodyStrong.copy(color = C.Accent2), Modifier.padding(top = 10.dp))
                        if (!m?.tagline.isNullOrBlank()) Text("«${m!!.tagline}»", T.body.copy(fontSize = 16.sp), Modifier.padding(top = 6.dp))
                        Text(m?.overview?.ifBlank { null } ?: "لا يوجد وصف. اضغط «تعريف يدوي» لاختيار العمل الصحيح.", T.body.copy(fontSize = 16.sp, color = C.Text.copy(alpha = 0.85f)),
                            Modifier.padding(top = 12.dp).fillMaxWidth(0.85f), maxLines = 6, overflow = TextOverflow.Ellipsis)
                        val crew = listOfNotNull(
                            m?.directors?.takeIf { it.isNotEmpty() }?.let { (if (t.isShow) "إنشاء: " else "إخراج: ") + it.joinToString("، ") },
                            m?.studios?.takeIf { it.isNotEmpty() }?.let { "إنتاج: " + it.joinToString("، ") },
                        )
                        crew.forEach { Text(it, T.small, Modifier.padding(top = 4.dp)) }
                        Spacer(Modifier.height(20.dp))
                        Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                            val resumeLabel = when {
                                resumeW != null && !resumeW.finished && resumeW.positionMs > 30_000 ->
                                    "استئناف " + (if (t.isShow) "م${resumeFile.season ?: 1}ح${resumeFile.episode} " else "") + formatTime(resumeW.positionMs)
                                t.isShow -> "تشغيل م${resumeFile.season ?: 1}ح${resumeFile.episode ?: 1}"
                                else -> "تشغيل"
                            }
                            PillButton(resumeLabel, Icons.Filled.PlayArrow, Modifier.focusRequester(playFocus), primary = true, onFocus = keepTop) { PlayerActivity.play(ctx, resumeFile.id) }
                            if (resumeW != null && resumeW.positionMs > 30_000) PillButton("من البداية", Icons.Filled.Replay, onFocus = keepTop) { PlayerActivity.play(ctx, resumeFile.id, 0) }
                            val fav = t.key in db.favorites
                            PillButton(if (fav) "في المفضلة" else "مفضلة", if (fav) Icons.Filled.Favorite else Icons.Filled.FavoriteBorder, onFocus = keepTop) { lib.toggleFavorite(t.key) }
                            PillButton("تعريف يدوي", Icons.Filled.Edit, onFocus = keepTop) { nav.go(Screen.Identify(t.key)) }
                            if (!t.isShow) {
                                val w = db.watch[t.files.first().id]?.finished == true
                                PillButton(if (w) "لم أشاهده" else "شاهدته", Icons.Filled.CheckCircle, onFocus = keepTop) { lib.markWatched(t.files.first().id, !w) }
                            }
                        }
                        resumeW?.takeIf { !it.finished && it.positionMs > 30_000 }?.let {
                            Box(Modifier.padding(top = 12.dp).width(320.dp).clip(RoundedCornerShape(3.dp))) { ProgressLine(it.progress) }
                        }
                    }
                }
            }

            if (t.isShow) {
                item {
                    Row(Modifier.padding(top = 34.dp), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        seasons.forEach { s ->
                            val name = m?.seasons?.firstOrNull { it.number == s }?.name?.takeIf { it.isNotBlank() } ?: if (s == 0) "حلقات خاصة" else "الموسم $s"
                            Focusable(shape = RoundedCornerShape(20.dp), onFocus = { season = s }, onClick = { season = s }) { focused ->
                                Text(name, T.bodyStrong.copy(color = if (focused) Color.Black else if (s == season) C.Accent else C.Text),
                                    Modifier.background(if (focused) C.Accent else if (s == season) C.Surface3 else C.Surface2).padding(horizontal = 18.dp, vertical = 9.dp))
                            }
                        }
                    }
                }
                item {
                    val eps = t.files.filter { (it.season ?: 1) == season }
                    LazyRow(Modifier.padding(top = 16.dp), horizontalArrangement = Arrangement.spacedBy(18.dp), contentPadding = PaddingValues(vertical = 10.dp)) {
                        items(eps, key = { it.id }) { f ->
                            val em = ShashaApp.metadata.episodeMeta(f)
                            val w = db.watch[f.id]
                            Column(Modifier.width(300.dp)) {
                                WideCard(
                                    "${f.episode ?: "?"}. ${em?.name?.ifBlank { null } ?: f.name.substringBeforeLast('.')}",
                                    listOfNotNull(em?.airDate, em?.runtime?.let { "${it}د" }).joinToString(" • ").ifBlank { null },
                                    em?.still ?: m?.backdrop, width = 300.dp,
                                    progress = if (w?.finished == true) 0f else w?.progress ?: 0f,
                                    watched = w?.finished == true,
                                    onLongClick = { lib.markWatched(f.id, w?.finished != true) },
                                ) { PlayerActivity.play(ctx, f.id) }
                                if (!em?.overview.isNullOrBlank()) Text(em!!.overview, T.small, maxLines = 3, overflow = TextOverflow.Ellipsis, modifier = Modifier.padding(top = 4.dp))
                            }
                        }
                    }
                }
            }

            if (!m?.cast.isNullOrEmpty()) {
                item { SectionHeader("طاقم العمل", Modifier.padding(top = 20.dp)) }
                item {
                    LazyRow(horizontalArrangement = Arrangement.spacedBy(18.dp), contentPadding = PaddingValues(vertical = 8.dp)) {
                        items(m!!.cast) { c ->
                            Column(Modifier.width(110.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                                Focusable(Modifier.size(96.dp), shape = CircleShape, onClick = {}) { _ ->
                                    Box(Modifier.fillMaxSize().background(C.Surface3))
                                    if (c.photo != null) AsyncImage(c.photo, null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
                                    else Text(c.name.take(1), T.h1, Modifier.align(Alignment.Center))
                                }
                                Text(c.name, T.label.copy(fontSize = 13.sp), maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.padding(top = 6.dp))
                                Text(c.role, T.small, maxLines = 1, overflow = TextOverflow.Ellipsis)
                            }
                        }
                    }
                }
            }

            item { SectionHeader("الملفات", Modifier.padding(top = 20.dp)) }
            items(t.files.take(if (t.isShow) 0 else 10)) { f ->
                Text("${f.name} • ${formatSize(f.size)}\n${f.folder}", T.small, Modifier.padding(vertical = 4.dp))
            }
            if (t.isShow) item { Text("${t.files.size} ملف • ${formatSize(t.files.sumOf { it.size })} • ${t.files.first().folder}", T.small) }
        }
    }
}

@Composable
fun IdentifyScreen(nav: Nav, key: String) {
    val lib = ShashaApp.library
    val titles by lib.titles.collectAsState()
    val t = titles.firstOrNull { it.key == key }
    var query by androidx.compose.runtime.saveable.rememberSaveable { androidx.compose.runtime.mutableStateOf(t?.files?.first()?.parsed?.title ?: t?.displayTitle ?: "") }
    var results by remember { androidx.compose.runtime.mutableStateOf<List<com.shasha.player.meta.MetadataService.Candidate>?>(null) }
    var busy by remember { androidx.compose.runtime.mutableStateOf(false) }
    val scope = androidx.compose.runtime.rememberCoroutineScope()
    fun search() { busy = true; scope.launch { results = try { ShashaApp.metadata.searchCandidates(query, null) } catch (e: Exception) { emptyList() }; busy = false } }
    LaunchedEffect(Unit) { search() }
    if (t == null) { Text("غير موجود", T.h1, Modifier.padding(60.dp)); return }

    Column(Modifier.fillMaxSize().padding(48.dp)) {
        Text("تعريف: ${t.files.first().name}", T.h2, maxLines = 1, overflow = TextOverflow.Ellipsis)
        if (ShashaApp.prefs.tmdbKey.isBlank()) Text("لنتائج أفضل للأفلام والمسلسلات أضف مفتاح TMDB من الإعدادات (الأنمي يعمل بدون مفتاح).", T.small.copy(color = C.Accent2))
        Row(Modifier.padding(vertical = 14.dp), verticalAlignment = Alignment.CenterVertically) {
            TextInput(query, { query = it }, "اسم الفيلم أو المسلسل", Modifier.width(520.dp), onDone = { search() })
            Spacer(Modifier.width(12.dp))
            PillButton(if (busy) "…" else "بحث", primary = true) { search() }
            Spacer(Modifier.width(12.dp))
            PillButton("إزالة التعريف") { ShashaApp.metadata.clearMatch(t.files.map { it.id }); nav.back() }
        }
        val r = results
        if (r != null && r.isEmpty() && !busy) Text("لا توجد نتائج", T.body)
        androidx.compose.foundation.lazy.grid.LazyVerticalGrid(
            androidx.compose.foundation.lazy.grid.GridCells.Adaptive(150.dp),
            horizontalArrangement = Arrangement.spacedBy(20.dp), verticalArrangement = Arrangement.spacedBy(20.dp),
            contentPadding = PaddingValues(8.dp),
        ) {
            items(r ?: emptyList(), key = { it.source + it.id }) { cnd ->
                Column {
                    PosterCard(cnd.title, cnd.poster, badge = cnd.year?.toString()) {
                        busy = true
                        scope.launch {
                            try { ShashaApp.metadata.apply(t.files.map { it.id }, cnd) } catch (_: Exception) {}
                            busy = false
                            val newKey = when (cnd.source) {
                                "tmdb" -> "tmdb:${if (cnd.isShow) "tv" else "movie"}:${cnd.id}"
                                "anilist" -> "anilist:${cnd.id}"
                                else -> "tvmaze:${cnd.id}"
                            }
                            nav.back()
                            if (nav.current is Screen.Details) nav.replaceTop(Screen.Details(newKey))
                        }
                    }
                    Text(cnd.subtitle, T.small)
                }
            }
        }
    }
}
