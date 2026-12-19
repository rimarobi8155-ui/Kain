package com.kain.assistant.ui.components

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.size
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.GraphicEq
import androidx.compose.material.icons.rounded.Mic
import androidx.compose.material.icons.rounded.Stop
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.unit.dp
import com.kain.assistant.model.AssistantState
import com.kain.assistant.ui.theme.HudAmberAccent
import com.kain.assistant.ui.theme.HudCyanPrimary

@Composable
fun JarvisCoreMic(
    assistantState: AssistantState,
    audioLevel: Float = 0f,
    onTap: () -> Unit,
    modifier: Modifier = Modifier
) {
    val activeColor = when (assistantState) {
        AssistantState.IDLE -> HudCyanPrimary
        AssistantState.LISTENING -> Color(0xFF00FFA3)
        AssistantState.PROCESSING -> HudAmberAccent
        AssistantState.SPEAKING -> HudCyanPrimary
    }

    Box(
        contentAlignment = Alignment.Center,
        modifier = modifier
            .size(150.dp)
            .clickable { onTap() }
    ) {
        Canvas(modifier = Modifier.fillMaxSize()) {
            val pulseBoost = if (assistantState == AssistantState.LISTENING) audioLevel * 12.dp.toPx() else 0f
            val coreRadius = (size.minDimension / 2.4f) + pulseBoost

            drawCircle(
                color = activeColor.copy(alpha = 0.2f),
                radius = coreRadius + 10.dp.toPx(),
                center = center,
                style = Stroke(width = 1.dp.toPx())
            )

            drawCircle(
                color = activeColor,
                radius = coreRadius,
                center = center,
                style = Stroke(width = 2.dp.toPx())
            )
        }

        val icon = when (assistantState) {
            AssistantState.IDLE -> Icons.Rounded.Mic
            AssistantState.LISTENING -> Icons.Rounded.GraphicEq
            AssistantState.PROCESSING -> Icons.Rounded.GraphicEq
            AssistantState.SPEAKING -> Icons.Rounded.Stop
        }

        Icon(
            imageVector = icon,
            contentDescription = "KAIN Mikrofon vezérlő",
            tint = activeColor,
            modifier = Modifier.size(44.dp)
        )
    }
}
