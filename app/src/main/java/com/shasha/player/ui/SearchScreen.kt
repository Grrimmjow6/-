package com.shasha.player.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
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
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.unit.dp
import com.shasha.player.ShashaApp
import com.shasha.player.data.FilenameParser
import kotlinx.coroutines.delay

@Composable
fun SearchScreen(nav: Nav) {
    val titles by ShashaApp.library.titles.collectAsState()
    var q by rememberSaveable { mutableStateOf("") }
    val f = remember { FocusRequester() }
    LaunchedEffect(Unit) { delay(250); try { f.requestFocus() } catch (_: Exception) {} }
    val nq = FilenameParser.normalize(q)
    val results = if (nq.isBlank()) emptyList() else titles.filter { t ->
        FilenameParser.normalize(t.displayTitle).contains(nq) ||
            FilenameParser.normalize(t.meta?.originalTitle ?: "").contains(nq) ||
            t.meta?.cast?.any { FilenameParser.normalize(it.name).contains(nq) } == true ||
            t.meta?.genres?.any { FilenameParser.normalize(it).contains(nq) } == true ||
            t.files.any { FilenameParser.normalize(it.name).contains(nq) }
    }
    Column(Modifier.fillMaxSize().padding(40.dp)) {
        Text("بحث في المكتبة", T.h1)
        TextInput(q, { q = it }, "اسم فيلم، مسلسل، ممثل أو نوع…", Modifier.width(620.dp).padding(vertical = 14.dp).focusRequester(f))
        if (nq.isNotBlank() && results.isEmpty()) Text("لا توجد نتائج", T.body)
        LazyVerticalGrid(
            GridCells.Adaptive(150.dp), contentPadding = PaddingValues(8.dp),
            horizontalArrangement = Arrangement.spacedBy(22.dp), verticalArrangement = Arrangement.spacedBy(24.dp),
        ) {
            items(results, key = { it.key }) { t ->
                PosterCard(t.displayTitle, t.meta?.poster, badge = t.year?.toString()) { nav.go(Screen.Details(t.key)) }
            }
        }
    }
}
