package com.shasha.player.ui

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.input.key.KeyEventType
import androidx.compose.ui.input.key.key
import androidx.compose.ui.input.key.onPreviewKeyEvent
import androidx.compose.ui.input.key.type
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil3.compose.AsyncImage

/** Base focusable surface with TV-style scale + glow + border animation. */
@OptIn(ExperimentalFoundationApi::class)
@Composable
fun Focusable(
    modifier: Modifier = Modifier,
    shape: Shape = RoundedCornerShape(12.dp),
    focusedScale: Float = 1.07f,
    onFocus: (() -> Unit)? = null,
    onLongClick: (() -> Unit)? = null,
    onClick: () -> Unit,
    content: @Composable BoxScope.(focused: Boolean) -> Unit,
) {
    var focused by remember { mutableStateOf(false) }
    val scale by animateFloatAsState(if (focused) focusedScale else 1f, spring(dampingRatio = 0.7f, stiffness = 500f), label = "s")
    val border by animateColorAsState(if (focused) C.Accent else Color.Transparent, label = "b")
    Box(
        modifier
            .graphicsLayer { scaleX = scale; scaleY = scale }
            .shadow(if (focused) 18.dp else 0.dp, shape, ambientColor = C.Accent, spotColor = C.Accent)
            .clip(shape)
            .border(2.5.dp, border, shape)
            .onFocusChanged { val f = it.isFocused; if (f != focused) { focused = f; if (f) onFocus?.invoke() } }
            .combinedClickable(
                interactionSource = remember { MutableInteractionSource() },
                indication = null,
                onLongClick = onLongClick,
                onClick = onClick,
            ),
    ) { content(focused) }
}

@Composable
fun PosterCard(
    title: String,
    poster: String?,
    modifier: Modifier = Modifier,
    width: Dp = 150.dp,
    progress: Float = 0f,
    badge: String? = null,
    watched: Boolean = false,
    onFocus: (() -> Unit)? = null,
    onLongClick: (() -> Unit)? = null,
    onClick: () -> Unit,
) {
    Column(modifier.width(width)) {
        Focusable(Modifier.fillMaxWidth().aspectRatio(2f / 3f), onFocus = onFocus, onLongClick = onLongClick, onClick = onClick) { _ ->
            Box(Modifier.fillMaxSize().background(Brush.verticalGradient(listOf(C.Surface3, C.Surface))))
            if (poster != null) AsyncImage(poster, null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
            else Text(title, T.h2.copy(fontSize = 16.sp, textAlign = TextAlign.Center), Modifier.align(Alignment.Center).padding(10.dp), maxLines = 4)
            if (badge != null) Text(
                badge, T.small.copy(color = Color.Black, fontWeight = FontWeight.Bold, fontSize = 10.sp),
                Modifier.align(Alignment.TopStart).padding(6.dp).background(C.Accent, RoundedCornerShape(4.dp)).padding(horizontal = 5.dp, vertical = 1.dp)
            )
            if (watched) Box(Modifier.align(Alignment.TopEnd).padding(6.dp).size(22.dp).background(C.Good, CircleShape), contentAlignment = Alignment.Center) {
                Icon(androidx.compose.material.icons.Icons.Filled.Check, null, Modifier.size(15.dp), tint = Color.Black)
            }
            if (progress > 0.01f) ProgressLine(progress, Modifier.align(Alignment.BottomCenter))
        }
        Spacer(Modifier.height(8.dp))
        Text(title, T.label.copy(fontSize = 13.sp), maxLines = 1, overflow = TextOverflow.Ellipsis)
    }
}

@Composable
fun WideCard(
    title: String,
    subtitle: String?,
    image: String?,
    modifier: Modifier = Modifier,
    width: Dp = 280.dp,
    progress: Float = 0f,
    watched: Boolean = false,
    onFocus: (() -> Unit)? = null,
    onLongClick: (() -> Unit)? = null,
    onClick: () -> Unit,
) {
    Column(modifier.width(width)) {
        Focusable(Modifier.fillMaxWidth().aspectRatio(16f / 9f), focusedScale = 1.05f, onFocus = onFocus, onLongClick = onLongClick, onClick = onClick) { focused ->
            Box(Modifier.fillMaxSize().background(Brush.linearGradient(listOf(C.Surface3, C.Surface))))
            if (image != null) AsyncImage(image, null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
            Box(Modifier.fillMaxSize().background(Brush.verticalGradient(listOf(Color.Transparent, Color.Black.copy(alpha = 0.75f)), startY = 120f)))
            if (focused) Box(Modifier.align(Alignment.Center).size(48.dp).background(C.Accent.copy(alpha = 0.92f), CircleShape), contentAlignment = Alignment.Center) {
                Icon(androidx.compose.material.icons.Icons.Filled.PlayArrow, null, tint = Color.Black, modifier = Modifier.size(30.dp))
            }
            if (watched) Box(Modifier.align(Alignment.TopEnd).padding(8.dp).size(22.dp).background(C.Good, CircleShape), contentAlignment = Alignment.Center) {
                Icon(androidx.compose.material.icons.Icons.Filled.Check, null, Modifier.size(15.dp), tint = Color.Black)
            }
            if (progress > 0.01f) ProgressLine(progress, Modifier.align(Alignment.BottomCenter))
        }
        Spacer(Modifier.height(8.dp))
        Text(title, T.label, maxLines = 1, overflow = TextOverflow.Ellipsis)
        if (subtitle != null) Text(subtitle, T.small, maxLines = 1, overflow = TextOverflow.Ellipsis)
    }
}

@Composable
fun ProgressLine(progress: Float, modifier: Modifier = Modifier) {
    Box(modifier.fillMaxWidth().height(4.dp).background(Color.White.copy(alpha = 0.25f))) {
        Box(Modifier.fillMaxWidth(progress.coerceIn(0f, 1f)).height(4.dp).background(C.Accent))
    }
}

@Composable
fun PillButton(
    text: String,
    icon: ImageVector? = null,
    modifier: Modifier = Modifier,
    primary: Boolean = false,
    onFocus: (() -> Unit)? = null,
    onClick: () -> Unit,
) {
    Focusable(modifier.height(48.dp), shape = RoundedCornerShape(24.dp), focusedScale = 1.06f, onFocus = onFocus, onClick = onClick) { focused ->
        val bg = when { focused -> C.Accent; primary -> Color.White.copy(alpha = 0.18f); else -> Color.White.copy(alpha = 0.10f) }
        val fg = if (focused) Color.Black else C.Text
        Row(Modifier.background(bg).padding(horizontal = 22.dp).fillMaxHeight(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.Center) {
            if (icon != null) { Icon(icon, null, tint = fg, modifier = Modifier.size(22.dp)); Spacer(Modifier.width(8.dp)) }
            Text(text, T.bodyStrong.copy(color = fg))
        }
    }
}

@Composable
fun IconCircleButton(icon: ImageVector, modifier: Modifier = Modifier, size: Dp = 52.dp, onFocus: (() -> Unit)? = null, onClick: () -> Unit) {
    Focusable(modifier.size(size), shape = CircleShape, focusedScale = 1.12f, onFocus = onFocus, onClick = onClick) { focused ->
        Box(Modifier.fillMaxSize().background(if (focused) C.Accent else Color.White.copy(alpha = 0.12f)), contentAlignment = Alignment.Center) {
            Icon(icon, null, tint = if (focused) Color.Black else C.Text, modifier = Modifier.size(size * 0.5f))
        }
    }
}

/** Row used in settings & player panels: OK = click, Left/Right = change value. */
@Composable
fun OptionRow(
    title: String,
    value: String? = null,
    modifier: Modifier = Modifier,
    icon: ImageVector? = null,
    selected: Boolean = false,
    description: String? = null,
    onLeft: (() -> Unit)? = null,
    onRight: (() -> Unit)? = null,
    onFocus: (() -> Unit)? = null,
    onClick: () -> Unit = { onRight?.invoke() },
) {
    val keyMod = if (onLeft != null || onRight != null) Modifier.onPreviewKeyEvent { e ->
        if (e.type != KeyEventType.KeyDown) return@onPreviewKeyEvent false
        // In RTL, physical left = "next" visually; we keep physical: left decreases, right increases.
        when (e.key) {
            Key.DirectionLeft -> { onLeft?.invoke(); onLeft != null }
            Key.DirectionRight -> { onRight?.invoke(); onRight != null }
            else -> false
        }
    } else Modifier
    Focusable(modifier.fillMaxWidth().then(keyMod), shape = RoundedCornerShape(10.dp), focusedScale = 1.02f, onFocus = onFocus, onClick = onClick) { focused ->
        Row(
            Modifier.fillMaxWidth().background(if (focused) C.Accent else if (selected) C.Surface3 else Color.Transparent)
                .padding(horizontal = 16.dp, vertical = 11.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            val fg = if (focused) Color.Black else C.Text
            if (icon != null) { Icon(icon, null, tint = fg, modifier = Modifier.size(22.dp)); Spacer(Modifier.width(12.dp)) }
            Column(Modifier.weight(1f)) {
                Text(title, T.label.copy(color = fg, fontWeight = if (selected) FontWeight.Bold else FontWeight.Normal))
                if (description != null) Text(description, T.small.copy(color = if (focused) Color.Black.copy(alpha = 0.7f) else C.TextFaint), maxLines = 3)
            }
            if (value != null) {
                if (onLeft != null) Text("‹ ", T.bodyStrong.copy(color = if (focused) Color.Black else C.TextFaint))
                Text(value, T.bodyStrong.copy(color = if (focused) Color.Black else C.Accent2))
                if (onRight != null) Text(" ›", T.bodyStrong.copy(color = if (focused) Color.Black else C.TextFaint))
            }
            if (selected && value == null) Icon(androidx.compose.material.icons.Icons.Filled.Check, null, tint = fg, modifier = Modifier.size(20.dp))
        }
    }
}

@Composable
fun SectionHeader(text: String, modifier: Modifier = Modifier) {
    Text(text, T.h2, modifier.padding(top = 18.dp, bottom = 10.dp))
}

@Composable
fun Chip(text: String, modifier: Modifier = Modifier, color: Color = Color.White.copy(alpha = 0.12f), textColor: Color = C.Text) {
    Text(text, T.small.copy(color = textColor, fontWeight = FontWeight.Bold), modifier.background(color, RoundedCornerShape(6.dp)).padding(horizontal = 8.dp, vertical = 3.dp))
}

fun formatTime(ms: Long): String {
    val t = (ms / 1000).coerceAtLeast(0)
    val h = t / 3600; val m = (t % 3600) / 60; val s = t % 60
    return if (h > 0) "%d:%02d:%02d".format(h, m, s) else "%02d:%02d".format(m, s)
}

fun formatSize(bytes: Long): String = when {
    bytes >= 1L shl 30 -> "%.2f GB".format(bytes / (1024.0 * 1024 * 1024))
    bytes >= 1L shl 20 -> "%.0f MB".format(bytes / (1024.0 * 1024))
    else -> "${bytes / 1024} KB"
}

fun formatRuntime(min: Int?): String? = min?.takeIf { it > 0 }?.let { if (it >= 60) "${it / 60}س ${it % 60}د" else "${it}د" }
