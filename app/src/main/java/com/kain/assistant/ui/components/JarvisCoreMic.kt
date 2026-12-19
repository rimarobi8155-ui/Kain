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
