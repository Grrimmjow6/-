package com.shasha.player.subs

import android.graphics.Bitmap
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shadow
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.shasha.player.core.Prefs
import com.shasha.player.ui.AppFonts

object SubPalette {
    val colors = listOf(
        "أبيض" to Color.White,
        "أسود" to Color.Black,
        "أصفر" to Color(0xFFFFE14D),
        "أصفر فاتح" to Color(0xFFFFF3B0),
        "سماوي" to Color(0xFF7FE7FF),
        "أخضر" to Color(0xFF9CFF8A),
        "برتقالي" to Color(0xFFFFB45C),
        "وردي" to Color(0xFFFFA8D8),
        "رمادي فاتح" to Color(0xFFD9D9D9),
        "أزرق داكن" to Color(0xFF0A1A3A),
    )
    fun color(i: Int) = colors[i.coerceIn(0, colors.lastIndex)].second
}

data class SubLook(
    val size: Int, val font: Int, val color: Int, val outlineColor: Int, val outlineWidth: Int,
    val bgOpacity: Int, val bold: Boolean, val shadow: Boolean, val lineSpacing: Int,
) {
    companion object {
        fun primary(p: Prefs) = SubLook(p.subSize, p.subFont, p.subColor, p.subOutlineColor, p.subOutlineWidth, p.subBgOpacity, p.subBold, p.subShadow, p.subLineSpacing)
        fun secondary(p: Prefs) = primary(p).copy(size = p.subSecondarySize, color = 8)
    }
}

/** Renders text with outline / shadow / background box exactly as configured. */
@Composable
fun StyledSubtitle(text: String, look: SubLook, modifier: Modifier = Modifier) {
    val family = AppFonts.subtitleFonts[look.font.coerceIn(0, AppFonts.subtitleFonts.lastIndex)].second
    val base = TextStyle(
        fontFamily = family,
        fontWeight = if (look.bold) FontWeight.Bold else FontWeight.Normal,
        fontSize = look.size.sp,
        lineHeight = (look.size * look.lineSpacing / 100f).sp,
        textAlign = TextAlign.Center,
        textDirection = TextDirection.Content,
    )
    val density = LocalDensity.current
    val bg = look.bgOpacity / 100f
    Box(
        modifier
            .then(if (bg > 0f) Modifier.background(Color.Black.copy(alpha = bg), RoundedCornerShape(6.dp)).padding(horizontal = 12.dp, vertical = 2.dp) else Modifier),
        contentAlignment = Alignment.Center,
    ) {
        if (look.outlineWidth > 0) {
            val w = with(density) { (look.outlineWidth * look.size / 34f).dp.toPx() }
            Text(text, style = base.copy(color = SubPalette.color(look.outlineColor), drawStyle = Stroke(width = w * 2, join = StrokeJoin.Round)))
        }
        Text(
            text,
            style = base.copy(
                color = SubPalette.color(look.color),
                shadow = if (look.shadow) Shadow(Color.Black.copy(alpha = 0.85f), Offset(3f, 4f), 8f) else null,
            ),
        )
    }
}

class BitmapCue(val bitmap: Bitmap, val x: Float, val y: Float, val w: Float)

/**
 * Full screen subtitle layer: primary (bottom), secondary (above primary or top), positioned cues (top),
 * and image based subtitles (PGS / VobSub / DVB).
 */
@Composable
fun SubtitleLayer(
    primary: List<String>,
    primaryTop: List<String>,
    secondary: List<String>,
    bitmaps: List<BitmapCue>,
    prefs: Prefs,
    controlsVisible: Boolean,
) {
    val lookP = SubLook.primary(prefs)
    val lookS = SubLook.secondary(prefs)
    BoxWithConstraints(Modifier.fillMaxSize()) {
        val h = maxHeight
        val bottom = h * (prefs.subBottomMargin / 100f) + if (controlsVisible) 150.dp else 0.dp
        // image subtitles
        for (b in bitmaps) {
            val img = remember(b.bitmap) { b.bitmap.asImageBitmap() }
            Image(img, null, Modifier.width(maxWidth * b.w).offset(x = maxWidth * b.x, y = h * b.y))
        }
        Column(
            Modifier.align(Alignment.BottomCenter).fillMaxWidth().padding(bottom = bottom, start = 60.dp, end = 60.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.Bottom,
        ) {
            if (!prefs.subSecondaryTop) for (s in secondary) StyledSubtitle(s, lookS, Modifier.padding(bottom = 4.dp))
            for (s in primary) StyledSubtitle(s, lookP, Modifier.padding(top = 2.dp))
        }
        Column(
            Modifier.align(Alignment.TopCenter).fillMaxWidth().padding(top = h * 0.05f, start = 60.dp, end = 60.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            for (s in primaryTop) StyledSubtitle(s, lookP)
            if (prefs.subSecondaryTop) for (s in secondary) StyledSubtitle(s, lookS)
        }
    }
}
