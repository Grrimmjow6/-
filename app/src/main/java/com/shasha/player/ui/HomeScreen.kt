package com.shasha.player.ui

import androidx.compose.animation.Crossfade
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material.icons.filled.Storage
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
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
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import coil3.compose.AsyncImage
import com.shasha.player.MainActivity
import com.shasha.player.ShashaApp
import com.shasha.player.data.Title
import com.shasha.player.data.VideoFile
import com.shasha.player.player.PlayerActivity
import kotlinx.coroutines.delay

data class Hero(val title: String, val image: String?, val line: String, val overview: String)

fun heroOf(t: Title): Hero {
    val m = t.meta
    val line = listOfNotNull(
        t.year?.toString(),
        m?.rating?.takeIf { it > 0 }?.let { "★ %.1f".format(it) },
        if (t.isShow) "${t.files.size} حلقة" else formatRuntime(m?.runtime),
        m?.genres?.take(3)?.joinToString(" • ")?.takeIf { it.isNotBlank() },
    ).joinToString("   ")
    return Hero(t.displayTitle, m?.backdrop ?: m?.poster, line, m?.overview ?: "")
}

@Composable
fun HomeScreen(nav: Nav) {
    val lib = ShashaApp.library
    val titles by lib.titles.collectAsState()
    val db by lib.db.collectAsState()
    val scanning by lib.scanning.collectAsState()
    val status by lib.scanStatus.collectAsState()
    val ctx = LocalContext.current
    var hero by remember { mutableStateOf<Hero?>(null) }
    val firstFocus = remember { FocusRequester() }

    LaunchedEffect(titles.isNotEmpty()) { if (titles.isNotEmpty()) { delay(250); try { firstFocus.requestFocus() } catch (_: Exception) {} } }
    if (hero == null) titles.firstOrNull { it.meta?.backdrop != null }?.let { hero = heroOf(it) }

    if (titles.isEmpty()) {
        EmptyHome(nav, scanning, status)
        return
    }

    // continue watching: most recent unfinished files
    val continueList: List<Pair<VideoFile, Title>> = remember(db.watch, titles) {
        val byFile = HashMap<String, Title>(); titles.forEach { t -> t.files.forEach { byFile[it.id] = t } }
        db.watch.entries.filter { !it.value.finished && it.value.positionMs > 30_000 && byFile.containsKey(it.key) }
            .sortedByDescending { it.value.updatedAt }.take(20)
            .mapNotNull { e -> val t = byFile[e.key]!!; t.files.firstOrNull { it.id == e.key }?.let { it to t } }
            .distinctBy { it.second.key }
    }
    // next up for shows: first unwatched episode after a watched one
    val movies = titles.filter { !it.isShow && !it.isAnime && it.meta != null }
    val shows = titles.filter { it.isShow && !it.isAnime && it.meta != null }
    val anime = titles.filter { it.isAnime && it.meta != null }
    val favorites = titles.filter { it.key in db.favorites }
    val unknown = titles.filter { it.meta == null }

    Box(Modifier.fillMaxSize()) {
        // hero backdrop
        Crossfade(hero?.image, label = "hero") { img ->
            Box(Modifier.fillMaxWidth().fillMaxHeight(0.72f)) {
                if (img != null) AsyncImage(img, null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop, alignment = Alignment.TopCenter)
                Box(Modifier.fillMaxSize().background(Brush.verticalGradient(listOf(Color.Transparent, C.Bg.copy(alpha = 0.6f), C.Bg))))
                Box(Modifier.fillMaxSize().background(Brush.horizontalGradient(listOf(C.Bg.copy(alpha = 0.1f), C.Bg.copy(alpha = 0.85f)))))
            }
        }
        LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(bottom = 60.dp)) {
            item {
                Column(Modifier.fillMaxWidth().height(330.dp).padding(start = 48.dp, end = 48.dp, top = 56.dp), verticalArrangement = Arrangement.Bottom) {
                    hero?.let { h ->
                        Text(h.title, T.hero, maxLines = 2, overflow = TextOverflow.Ellipsis, modifier = Modifier.fillMaxWidth(0.6f))
                        Spacer(Modifier.height(6.dp))
                        Text(h.line, T.bodyStrong.copy(color = C.Accent2))
                        Spacer(Modifier.height(8.dp))
                        Text(h.overview, T.body, maxLines = 3, overflow = TextOverflow.Ellipsis, modifier = Modifier.fillMaxWidth(0.55f))
                    }
                    if (scanning) Text("⟳ $status", T.small.copy(color = C.Accent2), Modifier.padding(top = 8.dp))
                }
            }
            if (continueList.isNotEmpty()) item {
                Row_("متابعة المشاهدة") {
                    items(continueList, key = { it.first.id }) { (f, t) ->
                        val ep = ShashaApp.metadata.episodeMeta(f)
                        val w = db.watch[f.id]
                        WideCard(
                            t.displayTitle,
                            if (t.isShow) "م${f.season ?: 1} ح${f.episode ?: "?"} • ${ep?.name ?: ""}" else "متبقي ${formatTime((w?.durationMs ?: 0) - (w?.positionMs ?: 0))}",
                            ep?.still ?: t.meta?.backdrop ?: t.meta?.poster,
                            Modifier.then(if (continueList.first().first.id == f.id) Modifier.focusRequester(firstFocus) else Modifier),
                            progress = w?.progress ?: 0f,
                            onFocus = { hero = heroOf(t) },
                            onLongClick = { nav.go(Screen.Details(t.key)) },
                        ) { PlayerActivity.play(ctx, f.id) }
                    }
                }
            }
            val firstRowNeedsFocus = continueList.isEmpty()
            fun posterRow(label: String, list: List<Title>, focusFirst: Boolean) = item(key = label) {
                Row_(label) {
                    items(list, key = { it.key }) { t ->
                        val watchedAll = t.files.all { db.watch[it.id]?.finished == true }
                        PosterCard(
                            t.displayTitle, t.meta?.poster,
                            Modifier.then(if (focusFirst && list.first().key == t.key) Modifier.focusRequester(firstFocus) else Modifier),
                            badge = t.files.firstOrNull()?.parsed?.let { p -> if (p.resolution == "2160p") "4K" else if (p.hdr != null) "HDR" else null },
                            watched = watchedAll,
                            progress = if (!t.isShow) db.watch[t.files.first().id]?.progress ?: 0f else 0f,
                            onFocus = { hero = heroOf(t) },
                        ) { nav.go(Screen.Details(t.key)) }
                    }
                }
            }
            val recent = titles.filter { it.meta != null }.sortedByDescending { it.addedAt }.take(20)
            if (recent.isNotEmpty()) posterRow("أُضيف حديثاً", recent, firstRowNeedsFocus)
            if (favorites.isNotEmpty()) posterRow("المفضلة", favorites, false)
            if (movies.isNotEmpty()) posterRow("أفلام", movies.sortedByDescending { it.addedAt }, false)
            if (shows.isNotEmpty()) posterRow("مسلسلات", shows.sortedByDescending { maxOf(it.lastActivity, it.addedAt) }, false)
            if (anime.isNotEmpty()) posterRow("أنمي", anime.sortedByDescending { maxOf(it.lastActivity, it.addedAt) }, false)
            val topRated = titles.filter { (it.meta?.rating ?: 0.0) >= 7.5 && (it.meta?.voteCount ?: 100) > 50 }.sortedByDescending { it.meta?.rating }.take(20)
            if (topRated.size >= 4) posterRow("الأعلى تقييماً", topRated, false)
            if (unknown.isNotEmpty()) item {
                Row_("ملفات غير معرّفة (اضغط مطولاً للتعريف)") {
                    items(unknown, key = { it.key }) { t ->
                        WideCard(
                            t.displayTitle, t.files.first().name, null,
                            Modifier.then(if (recent.isEmpty() && continueList.isEmpty() && unknown.first().key == t.key) Modifier.focusRequester(firstFocus) else Modifier),
                            width = 240.dp,
                            onFocus = { hero = Hero(t.displayTitle, null, t.files.first().folder, "") },
                            onLongClick = { nav.go(Screen.Identify(t.key)) },
                        ) { nav.go(Screen.Details(t.key)) }
                    }
                }
            }
        }
    }
}

@Composable
fun Row_(label: String, content: androidx.compose.foundation.lazy.LazyListScope.() -> Unit) {
    Column(Modifier.fillMaxWidth().padding(top = 18.dp)) {
        Text(label, T.h2, Modifier.padding(start = 48.dp, bottom = 12.dp))
        LazyRow(
            contentPadding = PaddingValues(horizontal = 48.dp, vertical = 10.dp),
            horizontalArrangement = Arrangement.spacedBy(18.dp),
            content = content,
        )
    }
}

@Composable
private fun EmptyHome(nav: Nav, scanning: Boolean, status: String) {
    val ctx = LocalContext.current
    Column(Modifier.fillMaxSize().padding(60.dp), verticalArrangement = Arrangement.Center, horizontalAlignment = Alignment.CenterHorizontally) {
        Text("مرحباً بك في شاشة", T.hero)
        Spacer(Modifier.height(10.dp))
        Text(
            if (scanning) "جاري البحث عن الأفلام والمسلسلات… $status"
            else "لم يتم العثور على فيديوهات بعد. وصّل USB أو أضف مجلد مشاركة من الكمبيوتر (SMB)، ثم اضغط فحص.",
            T.body, modifier = Modifier.width(640.dp),
        )
        Spacer(Modifier.height(24.dp))
        Row(horizontalArrangement = Arrangement.spacedBy(14.dp)) {
            val f = remember { FocusRequester() }
            LaunchedEffect(Unit) { delay(300); try { f.requestFocus() } catch (_: Exception) {} }
            PillButton("فحص الآن", Icons.Filled.Refresh, Modifier.focusRequester(f), primary = true) { (ctx as? androidx.activity.ComponentActivity)?.let { MainActivity.runScan(it) } }
            PillButton("المصادر / الشبكة", Icons.Filled.Storage) { nav.root(Screen.Sources) }
            PillButton("الإعدادات", Icons.Filled.Settings) { nav.root(Screen.Settings) }
        }
    }
}
