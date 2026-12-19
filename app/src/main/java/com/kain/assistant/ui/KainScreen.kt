assistantState = uiState.assistantState,
audioLevel = uiState.audioLevel,
onClick = onCoreTap,
size = if (isCompact) 150.dp else 220.dp
)
Spacer(modifier = Modifier.height(if (isCompact) 10.dp else 20.dp))
Text(
text = statusText,
color = statusColor,
fontFamily = FontFamily.Monospace,
fontWeight = FontWeight.Bold,
fontSize = if (isCompact) 11.sp else 13.sp,
letterSpacing = 1.5.sp,
textAlign = TextAlign.Center
)
val liveTranscript = uiState.partialTranscript.ifBlank { uiState.errorMessage.orEmpty() }
if (liveTranscript.isNotBlank()) {
Spacer(modifier = Modifier.height(6.dp))
Text(
text = liveTranscript,
color = if (uiState.errorMessage != null) HudCrimsonAlert else HudTextSecondary,
fontFamily = FontFamily.Monospace,
fontSize = 12.sp,
textAlign = TextAlign.Center,
maxLines = 2,
overflow = TextOverflow.Ellipsis,
modifier = Modifier.padding(horizontal = 16.dp)
)
}
}
}
@Composable
private fun PermissionBanner(onOpenSettings: () -> Unit) {
Surface(
modifier = Modifier.fillMaxWidth(),
shape = RoundedCornerShape(10.dp),
color = HudCrimsonAlert.copy(alpha = 0.15f),
border = BorderStroke(1.dp, HudCrimsonAlert.copy(alpha = 0.5f))
) {
Row(
modifier = Modifier
.fillMaxWidth()
.padding(horizontal = 12.dp, vertical = 6.dp),
verticalAlignment = Alignment.CenterVertically,
horizontalArrangement = Arrangement.SpaceBetween
) {
Text(
text = "A mikrofon jogosultság tiltva van.",
color = HudTextPrimary,
fontFamily = FontFamily.Monospace,
fontSize = 11.sp,
modifier = Modifier.weight(1f)
)
TextButton(onClick = onOpenSettings) {
Text(
text = "BEÁLLÍTÁSOK",
color = HudAmberAccent,
fontFamily = FontFamily.Monospace,
fontWeight = FontWeight.Bold,
fontSize = 11.sp
)
}
}
}
}
private tailrec fun Context.findActivity(): Activity? = when (this) {
is Activity -> this
is ContextWrapper -> baseContext.findActivity()
else -> null
}
