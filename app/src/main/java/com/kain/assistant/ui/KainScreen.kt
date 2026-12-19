package com.kain.assistant.ui

import android.Manifest
import android.app.Activity
import android.content.Context
import android.content.ContextWrapper
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.provider.Settings
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.systemBarsPadding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Settings
import androidx.compose.material.icons.rounded.VolumeOff
import androidx.compose.material.icons.rounded.VolumeUp
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import com.kain.assistant.model.AssistantState
import com.kain.assistant.model.KainUiState
import com.kain.assistant.ui.components.AiConfigDialog
import com.kain.assistant.ui.components.ConversationPanel
import com.kain.assistant.ui.components.HudBackground
import com.kain.assistant.ui.components.JarvisCoreMic
import com.kain.assistant.ui.theme.HudAmberAccent
import com.kain.assistant.ui.theme.HudCrimsonAlert
import com.kain.assistant.ui.theme.HudCyanPrimary
import com.kain.assistant.ui.theme.HudSurfaceDark
import com.kain.assistant.ui.theme.HudTextPrimary
import com.kain.assistant.ui.theme.HudTextSecondary

@Composable
fun KainScreen(viewModel: KainViewModel) {
    val uiState by viewModel.uiState.collectAsState()
    val context = LocalContext.current
    val activity = remember(context) { context.findActivity() }
    var permanentlyDenied by remember { mutableStateOf(false) }

    val permissionLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestPermission()
    ) { isGranted ->
        viewModel.updateMicPermission(isGranted)
        if (isGranted) {
            permanentlyDenied = false
            viewModel.onCoreMicTapped {}
        } else {
            val canAskAgain = activity?.let {
                ActivityCompat.shouldShowRequestPermissionRationale(it, Manifest.permission.RECORD_AUDIO)
            } ?: true
            permanentlyDenied = !canAskAgain
        }
    }

    LaunchedEffect(Unit) {
        val granted = ContextCompat.checkSelfPermission(
            context,
            Manifest.permission.RECORD_AUDIO
        ) == PackageManager.PERMISSION_GRANTED
        viewModel.updateMicPermission(granted)
    }

    Box(modifier = Modifier.fillMaxSize()) {
        HudBackground()

        BoxWithConstraints(
            modifier = Modifier
                .fillMaxSize()
                .systemBarsPadding()
                .imePadding()
                .padding(horizontal = 18.dp, vertical = 14.dp)
        ) {
            val isWideScreen = maxWidth >= 720.dp

            Column(modifier = Modifier.fillMaxSize()) {
                HudTopBar(
                    uiState = uiState,
                    onToggleAutoSpeak = viewModel::toggleAutoSpeak,
                    onOpenConfig = viewModel::openConfigDialog
                )

                if (permanentlyDenied && !uiState.hasMicPermission) {
                    Spacer(modifier = Modifier.height(8.dp))
                    PermissionBanner(
                        onOpenSettings = {
                            val intent = Intent(
                                Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                                Uri.fromParts("package", context.packageName, null)
                            )
                            context.startActivity(intent)
                        }
                    )
                }

                Spacer(modifier = Modifier.height(12.dp))

                if (isWideScreen) {
                    TabletHudLayout(
                        uiState = uiState,
                        onCoreTap = {
                            viewModel.onCoreMicTapped {
                                permissionLauncher.launch(Manifest.permission.RECORD_AUDIO)
                            }
                        },
                        onSendText = viewModel::sendTextCommand,
                        onClearHistory = viewModel::clearHistory,
                        modifier = Modifier.weight(1f)
                    )
                } else {
                    PhoneHudLayout(
                        uiState = uiState,
                        onCoreTap = {
                            viewModel.onCoreMicTapped {
                                permissionLauncher.launch(Manifest.permission.RECORD_AUDIO)
                            }
                        },
                        onSendText = viewModel::sendTextCommand,
                        onClearHistory = viewModel::clearHistory,
                        modifier = Modifier.weight(1f)
                    )
                }
            }
        }

        if (uiState.showConfigDialog) {
            AiConfigDialog(
                currentConfig = uiState.aiConfig,
                onDismiss = viewModel::dismissConfigDialog,
                onSave = viewModel::saveAiConfig
            )
        }
    }
}

@Composable
private fun HudTopBar(
    uiState: KainUiState,
    onToggleAutoSpeak: () -> Unit,
    onOpenConfig: () -> Unit
) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween
    ) {
        Column {
            Text(
                text = "K.A.I.N.",
                color = HudCyanPrimary,
                fontFamily = FontFamily.Monospace,
                fontWeight = FontWeight.ExtraBold,
                fontSize = 22.sp,
                letterSpacing = 4.sp
            )
            Text(
                text = if (uiState.aiConfig.isConfigured) {
                    "NEURAL LINK: ${uiState.aiConfig.model.uppercase()}"
                } else {
                    "CORE MODE: LOCAL DIAGNOSTICS"
                },
                color = if (uiState.aiConfig.isConfigured) Color(0xFF00FFA3) else HudAmberAccent,
                fontFamily = FontFamily.Monospace,
                fontSize = 10.sp,
                letterSpacing = 1.sp
            )
        }

        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Surface(
                shape = RoundedCornerShape(10.dp),
                color = HudSurfaceDark.copy(alpha = 0.85f),
                border = BorderStroke(
                    1.dp,
                    if (uiState.autoSpeak) HudCyanPrimary.copy(alpha = 0.45f) else HudTextSecondary.copy(alpha = 0.25f)
                )
            ) {
                IconButton(
                    onClick = onToggleAutoSpeak,
                    modifier = Modifier.size(40.dp)
                ) {
                    Icon(
                        imageVector = if (uiState.autoSpeak) Icons.Rounded.VolumeUp else Icons.Rounded.VolumeOff,
                        contentDescription = "Hangos válasz kapcsoló",
                        tint = if (uiState.autoSpeak) HudCyanPrimary else HudTextSecondary,
                        modifier = Modifier.size(20.dp)
                    )
                }
            }

            Surface(
                onClick = onOpenConfig,
                shape = RoundedCornerShape(10.dp),
                color = HudSurfaceDark.copy(alpha = 0.85f),
                border = BorderStroke(1.dp, HudCyanPrimary.copy(alpha = 0.45f))
            ) {
                Row(
                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 9.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Icon(
                        imageVector = Icons.Rounded.Settings,
                        contentDescription = "AI API beállítások",
                        tint = HudCyanPrimary,
                        modifier = Modifier.size(18.dp)
                    )
                    Text(
                        text = "AI API",
                        color = HudTextPrimary,
                        fontFamily = FontFamily.Monospace,
                        fontWeight = FontWeight.Bold,
                        fontSize = 12.sp,
                        letterSpacing = 1.sp
                    )
                }
            }
        }
    }
}

@Composable
private fun TabletHudLayout(
    uiState: KainUiState,
    onCoreTap: () -> Unit,
    onSendText: (String) -> Unit,
    onClearHistory: () -> Unit,
    modifier: Modifier = Modifier
) {
    Row(
        modifier = modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.spacedBy(16.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        CoreStatusSection(
            uiState = uiState,
            onCoreTap = onCoreTap,
            isCompact = false,
            modifier = Modifier
                .weight(0.42f)
                .fillMaxHeight()
        )

        ConversationPanel(
            messages = uiState.messages,
            onSendText = onSendText,
            onClearHistory = onClearHistory,
            modifier = Modifier
                .weight(0.58f)
                .fillMaxHeight()
        )
    }
}

@Composable
private fun PhoneHudLayout(
    uiState: KainUiState,
    onCoreTap: () -> Unit,
    onSendText: (String) -> Unit,
    onClearHistory: () -> Unit,
    modifier: Modifier = Modifier
) {
    Column(
        modifier = modifier.fillMaxWidth(),
        verticalArrangement = Arrangement.spacedBy(12.dp),
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        CoreStatusSection(
            uiState = uiState,
            onCoreTap = onCoreTap,
            isCompact = true,
            modifier = Modifier.fillMaxWidth()
        )

        ConversationPanel(
            messages = uiState.messages,
            onSendText = onSendText,
            onClearHistory = onClearHistory,
            modifier = Modifier
                .weight(1f)
                .fillMaxWidth()
        )
    }
}

@Composable
private fun CoreStatusSection(
    uiState: KainUiState,
    onCoreTap: () -> Unit,
    isCompact: Boolean,
    modifier: Modifier = Modifier
) {
    Column(
        modifier = modifier,
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center
    ) {
        JarvisCoreMic(
            assistantState = uiState.assistantState,
            onTap = onCoreTap
        )

        Spacer(modifier = Modifier.height(if (isCompact) 8.dp else 14.dp))

        val statusLabel = when (uiState.assistantState) {
            AssistantState.IDLE -> "RENDSZER KÉSZENLÉTBEN"
            AssistantState.LISTENING -> "HANGPARANCS FIGYELÉSE..."
            AssistantState.PROCESSING -> "ADATFELDOLGOZÁS..."
            AssistantState.SPEAKING -> "VÁLASZ KÖZLÉSE..."
        }

        Text(
            text = statusLabel,
            color = HudCyanPrimary,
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
