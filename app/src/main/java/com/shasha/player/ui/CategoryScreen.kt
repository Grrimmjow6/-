package com.shasha.player.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.unit.dp
import com.shasha.player.ShashaApp
import kotlinx.coroutines.delay

@Composable
fun CategoryScreen(nav: Nav, kind: Int) {
    val titles by ShashaApp.library.titles.collectAsState()
    val db by ShashaApp.library.db.collectAsState()
    var sort by remember { mutableIntStateOf(0) }
    var genre by remember { mutableStateOf<String?>(null) }
    val base = titles.filter {
        when (kind) { 0 -> !it.isShow && !it.isAnime; 1 -> it.isShow && !it.isAnime; else -> it.isAnime }
    }
    val genres = base.flatMap { it.meta?.genres ?: emptyList() }.groupingBy { it }.eachCount().entries.sortedByDescending { it.value }.take(12).map { it.key }
    val list = base.filter { genre == null || it.meta?.genres?.contains(genre) == true }.let { l ->
        when (sort) {
            1 -> l.sortedBy { it.displayTitle.lowercase() }
            2 -> l.sortedByDescending { it.year ?: 0 }
            3 -> l.sortedByDescending { it.meta?.rating ?: 0.0 }
            4 -> l.sortedByDescending { it.lastActivity }
            else -> l.sortedByDescending { it.addedAt }
        }
    }
    val sorts = listOf("الأحدث إضافة", "الاسم", "سنة الإصدار", "التقييم", "آخر مشاهدة")
    val first = remember { FocusRequester() }
    LaunchedEffect(kind) { delay(250); try { first.requestFocus() } catch (_: Exception) {} }

    Column(Modifier.fillMaxSize().padding(start = 40.dp, end = 40.dp, top = 30.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(listOf("الأفلام", "المسلسلات", "الأنمي")[kind] + "  (${list.size})", T.h1)
            Spacer(Modifier.weight(1f))
            PillButton("ترتيب: ${sorts[sort]}", modifier = Modifier.focusRequester(first)) { sort = (sort + 1) % sorts.size }
            Spacer(Modifier.width(10.dp))
            PillButton("النوع: ${genre ?: "الكل"}") {
                val all = listOf<String?>(null) + genres
                genre = all[(all.indexOf(genre) + 1) % all.size]
            }
        }
        LazyVerticalGrid(
            GridCells.Adaptive(150.dp),
            Modifier.fillMaxSize(),
            contentPadding = PaddingValues(vertical = 24.dp, horizontal = 8.dp),
            horizontalArrangement = Arrangement.spacedBy(22.dp),
            verticalArrangement = Arrangement.spacedBy(26.dp),
        ) {
            items(list, key = { it.key }) { t ->
                PosterCard(
                    t.displayTitle, t.meta?.poster,
                    watched = t.files.all { db.watch[it.id]?.finished == true },
                    progress = if (!t.isShow) db.watch[t.files.first().id]?.progress ?: 0f else 0f,
                    badge = t.year?.toString(),
                    onLongClick = { nav.go(Screen.Identify(t.key)) },
                ) { nav.go(Screen.Details(t.key)) }
            }
        }
    }
}
