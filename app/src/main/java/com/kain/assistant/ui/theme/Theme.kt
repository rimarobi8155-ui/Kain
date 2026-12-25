package com.kain.assistant.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

val HudBackgroundDark = Color(0xFF03070D)
val HudSurfaceDark = Color(0xFF08121E)
val HudSurfaceVariant = Color(0xFF0D1D2F)
val HudCyanPrimary = Color(0xFF00E5FF)
val HudCyanDim = Color(0xFF007A99)
val HudAmberAccent = Color(0xFFFFB300)
val HudCrimsonAlert = Color(0xFFFF3D57)
val HudTextPrimary = Color(0xFFE6F7FF)
val HudTextSecondary = Color(0xFF7CA4BA)

private val KainColorScheme = darkColorScheme(
    primary = HudCyanPrimary,
    onPrimary = Color(0xFF001F26),
    secondary = HudAmberAccent,
    onSecondary = Color(0xFF1F1400),
    background = HudBackgroundDark,
    onBackground = HudTextPrimary,
    surface = HudSurfaceDark,
    onSurface = HudTextPrimary,
    surfaceVariant = HudSurfaceVariant,
    onSurfaceVariant = HudTextSecondary,
    error = HudCrimsonAlert
)

@Composable
fun KainTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = KainColorScheme,
        content = content
    )
}
object KainColors {
    val Background = Color(0xFF0A0D12)
    val Surface = Color(0xFF131822)
    val Primary = Color(0xFF38BDF8)
    val TextPrimary = Color(0xFFF8FAFC)
    val TextSecondary = Color(0xFF94A3B8)
}
val VoidBlack = Color(0xFF0A0D12)
