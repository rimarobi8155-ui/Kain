package com.kain.assistant.ui.components

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import com.kain.assistant.ui.theme.HudBackgroundDark
import com.kain.assistant.ui.theme.HudCyanPrimary

@Composable
fun HudBackground(modifier: Modifier = Modifier) {
    Canvas(modifier = modifier.fillMaxSize()) {
        drawRect(
            brush = Brush.radialGradient(
                colors = listOf(
                    Color(0xFF0A1D33),
                    HudBackgroundDark
                ),
                center = Offset(size.width * 0.5f, size.height * 0.35f),
                radius = size.maxDimension * 0.85f
            )
        )

        val stepPx = 42.dp.toPx()
        val gridColor = HudCyanPrimary.copy(alpha = 0.045f)

        var x = 0f
        while (x < size.width) {
            drawLine(
                color = gridColor,
                start = Offset(x, 0f),
                end = Offset(x, size.height),
                strokeWidth = 1f
            )
            x += stepPx
        }

        var y = 0f
        while (y < size.height) {
            drawLine(
                color = gridColor,
                start = Offset(0f, y),
                end = Offset(size.width, y),
                strokeWidth = 1f
            )
            y += stepPx
        }

        val bracketLen = 28.dp.toPx()
        val margin = 14.dp.toPx()
        val bracketColor = HudCyanPrimary.copy(alpha = 0.38f)
        val stroke = 2.dp.toPx()

        drawLine(bracketColor, Offset(margin, margin), Offset(margin + bracketLen, margin), stroke)
        drawLine(bracketColor, Offset(margin, margin), Offset(margin, margin + bracketLen), stroke)

        drawLine(bracketColor, Offset(size.width - margin, margin), Offset(size.width - margin - bracketLen, margin), stroke)
        drawLine(bracketColor, Offset(size.width - margin, margin), Offset(size.width - margin, margin + bracketLen), stroke)

        drawLine(bracketColor, Offset(margin, size.height - margin), Offset(margin + bracketLen, size.height - margin), stroke)
        drawLine(bracketColor, Offset(margin, size.height - margin), Offset(margin, size.height - margin - bracketLen), stroke)

        drawLine(bracketColor, Offset(size.width - margin, size.height - margin), Offset(size.width - margin - bracketLen, size.height - margin), stroke)
        drawLine(bracketColor, Offset(size.width - margin, size.height - margin), Offset(size.width - margin, size.height - margin - bracketLen), stroke)
    }
}
