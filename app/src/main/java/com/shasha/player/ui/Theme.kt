package com.shasha.player.ui

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.sp
import com.shasha.player.R

object C {
    val Bg = Color(0xFF0B0D12)
    val Surface = Color(0xFF141821)
    val Surface2 = Color(0xFF1C2230)
    val Surface3 = Color(0xFF262D3D)
    val Accent = Color(0xFFE5A03A)
    val Accent2 = Color(0xFFFFC56B)
    val Text = Color(0xFFF3F4F7)
    val TextDim = Color(0xFFA2AABA)
    val TextFaint = Color(0xFF6B7385)
    val Good = Color(0xFF4CD08A)
    val Bad = Color(0xFFFF6B6B)
}

object AppFonts {
    val Ui = FontFamily(Font(R.font.plex_arabic_regular), Font(R.font.plex_arabic_bold, FontWeight.Bold))
    val Title = FontFamily(Font(R.font.cairo_regular), Font(R.font.cairo_bold, FontWeight.Bold))

    /** Fonts offered for subtitles. */
    val subtitleFonts: List<Pair<String, FontFamily>> = listOf(
        "Cairo" to Title,
        "Tajawal" to FontFamily(Font(R.font.tajawal_regular), Font(R.font.tajawal_bold, FontWeight.Bold)),
        "Almarai" to FontFamily(Font(R.font.almarai_regular), Font(R.font.almarai_bold, FontWeight.Bold)),
        "IBM Plex Arabic" to Ui,
        "Noto Naskh" to FontFamily(Font(R.font.noto_naskh_regular), Font(R.font.noto_naskh_bold, FontWeight.Bold)),
        "Amiri" to FontFamily(Font(R.font.amiri_regular), Font(R.font.amiri_bold, FontWeight.Bold)),
        "خط النظام" to FontFamily.SansSerif,
    )
}

object T {
    val hero = TextStyle(fontFamily = AppFonts.Title, fontWeight = FontWeight.Bold, fontSize = 40.sp, color = C.Text, lineHeight = 48.sp)
    val h1 = TextStyle(fontFamily = AppFonts.Title, fontWeight = FontWeight.Bold, fontSize = 28.sp, color = C.Text)
    val h2 = TextStyle(fontFamily = AppFonts.Title, fontWeight = FontWeight.Bold, fontSize = 20.sp, color = C.Text)
    val body = TextStyle(fontFamily = AppFonts.Ui, fontSize = 15.sp, color = C.TextDim, lineHeight = 24.sp)
    val bodyStrong = TextStyle(fontFamily = AppFonts.Ui, fontSize = 15.sp, color = C.Text, fontWeight = FontWeight.Bold)
    val small = TextStyle(fontFamily = AppFonts.Ui, fontSize = 12.sp, color = C.TextDim)
    val label = TextStyle(fontFamily = AppFonts.Ui, fontSize = 14.sp, color = C.Text)
}

@Composable
fun ShashaTheme(rtl: Boolean = true, content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = darkColorScheme(
            primary = C.Accent, onPrimary = Color.Black, background = C.Bg, surface = C.Surface,
            onSurface = C.Text, onBackground = C.Text, secondary = C.Accent2,
        ),
    ) {
        CompositionLocalProvider(LocalLayoutDirection provides if (rtl) LayoutDirection.Rtl else LayoutDirection.Ltr) {
            content()
        }
    }
}

/** Text with the style as second positional argument (project-wide convention). */
@Composable
fun Text(
    text: String,
    style: TextStyle = T.body,
    modifier: androidx.compose.ui.Modifier = androidx.compose.ui.Modifier,
    maxLines: Int = Int.MAX_VALUE,
    overflow: androidx.compose.ui.text.style.TextOverflow = androidx.compose.ui.text.style.TextOverflow.Clip,
    textAlign: androidx.compose.ui.text.style.TextAlign? = null,
) {
    androidx.compose.material3.Text(
        text = text,
        modifier = modifier,
        style = if (textAlign != null) style.copy(textAlign = textAlign) else style,
        maxLines = maxLines,
        overflow = overflow,
    )
}
