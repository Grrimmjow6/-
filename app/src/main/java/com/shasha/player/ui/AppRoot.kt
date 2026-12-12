package com.shasha.player.ui

import androidx.activity.compose.BackHandler
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AutoAwesome
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.Movie
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material.icons.filled.Storage
import androidx.compose.material.icons.filled.Tv
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

sealed class Screen {
    data object Home : Screen()
    data class Category(val kind: Int) : Screen()   // 0 movies, 1 shows, 2 anime
    data class Details(val key: String) : Screen()
    data class Identify(val key: String) : Screen()
    data object Sources : Screen()
    data class Browse(val path: String) : Screen()
    data object Search : Screen()
    data object Settings : Screen()
}

class Nav {
    val stack = mutableStateListOf<Screen>(Screen.Home)
    val current get() = stack.last()
    fun go(s: Screen) { stack.add(s) }
    fun replaceTop(s: Screen) { stack[stack.lastIndex] = s }
    fun root(s: Screen) { stack.clear(); stack.add(s) }
    fun back(): Boolean = if (stack.size > 1) { stack.removeAt(stack.lastIndex); true } else false
}

@Composable
fun AppRoot() {
    val nav = remember { Nav() }
    BackHandler(enabled = nav.stack.size > 1) { nav.back() }
    Row(Modifier.fillMaxSize().background(C.Bg)) {
        val cur = nav.current
        val showRail = cur !is Screen.Details && cur !is Screen.Identify
        if (showRail) SideRail(nav)
        Box(Modifier.weight(1f).fillMaxHeight()) {
            AnimatedContent(cur, transitionSpec = { fadeIn() togetherWith fadeOut() }, label = "nav") { s ->
                when (s) {
                    Screen.Home -> HomeScreen(nav)
                    is Screen.Category -> CategoryScreen(nav, s.kind)
                    is Screen.Details -> DetailsScreen(nav, s.key)
                    is Screen.Identify -> IdentifyScreen(nav, s.key)
                    Screen.Sources -> SourcesScreen(nav)
                    is Screen.Browse -> BrowseScreen(nav, s.path)
                    Screen.Search -> SearchScreen(nav)
                    Screen.Settings -> SettingsScreen(nav)
                }
            }
        }
    }
}

private class RailItem(val icon: ImageVector, val label: String, val screen: Screen)

@Composable
private fun SideRail(nav: Nav) {
    val items = listOf(
        RailItem(Icons.Filled.Home, "الرئيسية", Screen.Home),
        RailItem(Icons.Filled.Search, "بحث", Screen.Search),
        RailItem(Icons.Filled.Movie, "أفلام", Screen.Category(0)),
        RailItem(Icons.Filled.Tv, "مسلسلات", Screen.Category(1)),
        RailItem(Icons.Filled.AutoAwesome, "أنمي", Screen.Category(2)),
        RailItem(Icons.Filled.Storage, "المصادر", Screen.Sources),
        RailItem(Icons.Filled.Settings, "الإعدادات", Screen.Settings),
    )
    Column(
        Modifier.width(92.dp).fillMaxHeight().background(C.Surface.copy(alpha = 0.6f)).padding(vertical = 26.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Text("شاشة", T.h2.copy(color = C.Accent, fontSize = 22.sp))
        Spacer(Modifier.height(18.dp))
        for (it in items) {
            val selected = nav.current == it.screen || (nav.current is Screen.Browse && it.screen == Screen.Sources)
            Focusable(Modifier.size(width = 76.dp, height = 64.dp), shape = RoundedCornerShape(14.dp), focusedScale = 1.08f, onClick = { nav.root(it.screen) }) { focused ->
                Column(
                    Modifier.fillMaxSize().background(if (focused) C.Accent else if (selected) C.Surface3 else Color.Transparent),
                    horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center,
                ) {
                    val tint = if (focused) Color.Black else if (selected) C.Accent else C.TextDim
                    Icon(it.icon, null, tint = tint, modifier = Modifier.size(26.dp))
                    Text(it.label, T.small.copy(color = tint, fontSize = 11.sp))
                }
            }
        }
    }
}
