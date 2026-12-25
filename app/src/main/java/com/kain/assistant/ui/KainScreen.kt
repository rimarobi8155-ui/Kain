package com.kain.assistant.ui.main

import android.Manifest
import android.content.pm.PackageManager
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.Send
import androidx.compose.material.icons.rounded.DeleteOutline
import androidx.compose.material.icons.rounded.History
import androidx.compose.material.icons.rounded.Tune
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.kain.assistant.core.model.AssistantState
import com.kain.assistant.core.model.ChatMessage
import com.kain.assistant.ui.components.CircularSoundWave
import com.kain.assistant.ui.components.GlowingMicButton
import com.kain.assistant.ui.components.ModulesBottomSheet
import com.kain.assistant.ui.theme.KainColors

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun KainScreen(viewModel: KainViewModel = viewModel()) {
    val uiState by viewModel.uiState.collectAsStateWithLifecycle()
    val isAccessibilityConnected by viewModel.isAccessibilityConnected.collectAsStateWithLifecycle()
    val pendingAutomation by viewModel.pendingAutomation.collectAsStateWithLifecycle()
    val accessibilityStatusMessage by viewModel.accessibilityStatusMessage.collectAsStateWithLifecycle()
    val context = LocalContext.current

    var showModulesSheet by remember { mutableStateOf(false) }
    var showHistorySheet by remember { mutableStateOf(false) }
    var textInput by remember { mutableStateOf("") }

    val micPermissionLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestPermission()
    ) { granted ->
        if (granted) {
            viewModel.onMicClicked()
        } else {
            viewModel.onPermissionDenied()
        }
    }

    fun handleMicTap() {
        val state = uiState.assistantState
        if (state == AssistantState.LISTENING || state == AssistantState.SPEAKING) {
            viewModel.onMicClicked()
            return
        }
        val hasPermission = ContextCompat.checkSelfPermission(
            context,
            Manifest.permission.RECORD_AUDIO
        ) == PackageManager.PERMISSION_GRANTED
        if (hasPermission) {
            viewModel.onMicClicked()
        } else {
            micPermissionLauncher.launch(Manifest.permission.RECORD_AUDIO)
        }
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(
                brush = Brush.verticalGradient(
                    colors = listOf(
                        KainColors.VoidBlack,
                        Color(0xFF040A16),
                        KainColors.VoidBlack
                    )
                )
            )
            .statusBarsPadding()
            .navigationBarsPadding()
            .imePadding()
    ) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(horizontal = 20.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            // Felső vezérlősáv
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(top = 12.dp, bottom = 8.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Text(
                    text = "KAIN",
                    color = KainColors.IceText,
                    fontSize = 22.sp,
                    fontWeight = FontWeight.Bold,
                    letterSpacing = 5.sp
                )

                Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                    IconButton(onClick = { showHistorySheet = true }) {
                        Icon(
                            imageVector = Icons.Rounded.History,
                            contentDescription = "Előzmények",
                            tint = KainColors.MutedBlueGray
                        )
                    }
                    IconButton(onClick = { showModulesSheet = true }) {
                        Icon(
                            imageVector = Icons.Rounded.Tune,
                            contentDescription = "Modulok és beállítások",
                            tint = KainColors.NeonCyan
                        )
                    }
                }
            }

            Spacer(modifier = Modifier.weight(0.45f))

            // Állapotjelző címke
            val statusColor = when (uiState.assistantState) {
                AssistantState.ERROR -> KainColors.ErrorRed
                AssistantState.LISTENING -> KainColors.NeonCyan
                AssistantState.SPEAKING -> KainColors.ElectricBlue
                else -> KainColors.MutedBlueGray
            }

            Text(
                text = uiState.assistantState.hudLabel,
                color = statusColor,
                fontSize = 12.sp,
                fontWeight = FontWeight.SemiBold,
                letterSpacing = 3.sp
            )

            Spacer(modifier = Modifier.height(10.dp))

            // Központi animált kör alakú hanghullám + világító mikrofon gomb
            Box(
                contentAlignment = Alignment.Center,
                modifier = Modifier.size(320.dp)
            ) {
                CircularSoundWave(
                    state = uiState.assistantState,
                    audioAmplitude = uiState.audioAmplitude,
                    size = 320.dp
                )
                GlowingMicButton(
                    state = uiState.assistantState,
                    onClick = { handleMicTap() }
                )
            }

            Spacer(modifier = Modifier.height(12.dp))

            // Élő átirat vagy legutóbbi felhasználói kérdés
            val transcriptText = when {
                uiState.partialTranscript.isNotBlank() -> "\"${uiState.partialTranscript}\""
                uiState.lastUserMessage.isNotBlank() -> "\"${uiState.lastUserMessage}\""
                else -> ""
            }
            if (transcriptText.isNotEmpty()) {
                Text(
                    text = transcriptText,
                    color = KainColors.MutedBlueGray,
                    fontSize = 14.sp,
                    textAlign = TextAlign.Center,
                    modifier = Modifier.padding(horizontal = 12.dp)
                )
                Spacer(modifier = Modifier.height(10.dp))
            }

            // KAIN válaszpanel
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(KainColors.DeepNavy.copy(alpha = 0.82f), RoundedCornerShape(18.dp))
                    .border(
                        width = 1.dp,
                        color = KainColors.NeonCyan.copy(alpha = 0.16f),
                        shape = RoundedCornerShape(18.dp)
                    )
                    .padding(horizontal = 18.dp, vertical = 16.dp)
            ) {
                Text(
                    text = uiState.lastAssistantMessage,
                    color = KainColors.IceText,
                    fontSize = 15.sp,
                    lineHeight = 22.sp,
                    textAlign = TextAlign.Center,
                    modifier = Modifier.fillMaxWidth()
                )
            }

            // Jóváhagyási kártya AccessibilityService műveletekhez
            AnimatedVisibility(
                visible = pendingAutomation != null,
                enter = fadeIn(),
                exit = fadeOut()
            ) {
                pendingAutomation?.let { req ->
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(top = 10.dp)
                            .background(KainColors.PanelDark, RoundedCornerShape(16.dp))
                            .border(
                                width = 1.dp,
                                color = KainColors.NeonCyan.copy(alpha = 0.45f),
                                shape = RoundedCornerShape(16.dp)
                            )
                            .padding(14.dp)
                    ) {
                        Text(
                            text = "JÓVÁHAGYÁS SZÜKSÉGES · ${req.source}",
                            color = KainColors.NeonCyan,
                            fontSize = 11.sp,
                            fontWeight = FontWeight.SemiBold,
                            letterSpacing = 1.sp
                        )
                        Spacer(modifier = Modifier.height(6.dp))
                        Text(
                            text = req.command.description,
                            color = KainColors.IceText,
                            fontSize = 14.sp,
                            fontWeight = FontWeight.Medium
                        )
                        Spacer(modifier = Modifier.height(10.dp))
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            TextButton(
                                onClick = { viewModel.cancelPendingAutomation(req.id) },
                                modifier = Modifier.weight(1f)
                            ) {
                                Text("Elutasítás", color = KainColors.MutedBlueGray)
                            }
                            Button(
                                onClick = { viewModel.approvePendingAutomation(req.id) },
                                colors = ButtonDefaults.buttonColors(
                                    containerColor = KainColors.NeonCyan,
                                    contentColor = KainColors.VoidBlack
                                ),
                                shape = RoundedCornerShape(10.dp),
                                modifier = Modifier.weight(1.4f)
                            ) {
                                Text(
                                    text = "Engedélyezem a műveletet",
                                    fontSize = 12.sp,
                                    fontWeight = FontWeight.SemiBold
                                )
                            }
                        }
                    }
                }
            }

            // Hibajelzés
            AnimatedVisibility(
                visible = uiState.errorMessage != null,
                enter = fadeIn(),
                exit = fadeOut()
            ) {
                uiState.errorMessage?.let { err ->
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(top = 10.dp)
                            .background(KainColors.ErrorRed.copy(alpha = 0.12f), RoundedCornerShape(12.dp))
                            .border(1.dp, KainColors.ErrorRed.copy(alpha = 0.35f), RoundedCornerShape(12.dp))
                            .padding(horizontal = 12.dp, vertical = 8.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Text(
                            text = err,
                            color = KainColors.ErrorRed,
                            fontSize = 12.sp,
                            modifier = Modifier.weight(1f)
                        )
                        TextButton(onClick = { viewModel.dismissError() }) {
                            Text("OK", color = KainColors.IceText, fontSize = 12.sp)
                        }
                    }
                }
            }

            Spacer(modifier = Modifier.weight(0.55f))

            // Gyorsparancs gombok
            val quickCommands = listOf("Mennyi az idő?", "Akkumulátor állapota", "Mit tudsz?")
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                quickCommands.forEach { cmd ->
                    Box(
                        modifier = Modifier
                            .clip(RoundedCornerShape(12.dp))
                            .background(KainColors.PanelDark)
                            .border(
                                width = 1.dp,
                                color = KainColors.NeonCyan.copy(alpha = 0.2f),
                                shape = RoundedCornerShape(12.dp)
                            )
                            .clickable { viewModel.submitTextQuery(cmd) }
                            .padding(horizontal = 14.dp, vertical = 9.dp)
                    ) {
                        Text(
                            text = cmd,
                            color = KainColors.IceText.copy(alpha = 0.88f),
                            fontSize = 13.sp
                        )
                    }
                }
            }

            Spacer(modifier = Modifier.height(10.dp))

            // Szöveges bevitel hang mellett
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(bottom = 14.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                OutlinedTextField(
                    value = textInput,
                    onValueChange = { textInput = it },
                    singleLine = true,
                    placeholder = {
                        Text(
                            text = "Írj üzenetet a KAIN-nak...",
                            color = KainColors.MutedBlueGray
                        )
                    },
                    keyboardOptions = KeyboardOptions(imeAction = ImeAction.Send),
                    keyboardActions = KeyboardActions(
                        onSend = {
                            if (textInput.isNotBlank()) {
                                viewModel.submitTextQuery(textInput)
                                textInput = ""
                            }
                        }
                    ),
                    colors = OutlinedTextFieldDefaults.colors(
                        focusedBorderColor = KainColors.NeonCyan,
                        unfocusedBorderColor = KainColors.MutedBlueGray.copy(alpha = 0.28f),
                        focusedContainerColor = KainColors.DeepNavy,
                        unfocusedContainerColor = KainColors.DeepNavy,
                        focusedTextColor = KainColors.IceText,
                        unfocusedTextColor = KainColors.IceText,
                        cursorColor = KainColors.NeonCyan
                    ),
                    shape = RoundedCornerShape(16.dp),
                    modifier = Modifier.weight(1f)
                )

                IconButton(
                    onClick = {
                        if (textInput.isNotBlank()) {
                            viewModel.submitTextQuery(textInput)
                            textInput = ""
                        }
                    },
                    modifier = Modifier
                        .size(50.dp)
                        .clip(CircleShape)
                        .background(
                            if (textInput.isNotBlank()) KainColors.NeonCyan else KainColors.PanelDark
                        )
                ) {
                    Icon(
                        imageVector = Icons.AutoMirrored.Rounded.Send,
                        contentDescription = "Küldés",
                        tint = if (textInput.isNotBlank()) KainColors.VoidBlack else KainColors.MutedBlueGray
                    )
                }
            }
        }
    }

    if (showModulesSheet) {
        ModulesBottomSheet(
            skills = uiState.installedSkills,
            apiKey = uiState.geminiApiKey,
            isAccessibilityConnected = isAccessibilityConnected,
            accessibilityStatusMessage = accessibilityStatusMessage,
            onOpenAccessibilitySettings = viewModel::openAccessibilitySettings,
            onToggleSkill = viewModel::toggleSkill,
            onApiKeySave = viewModel::updateApiKey,
            onDismiss = { showModulesSheet = false }
        )
    }

    if (showHistorySheet) {
        HistoryBottomSheet(
            messages = uiState.history,
            onClear = viewModel::clearHistory,
            onDismiss = { showHistorySheet = false }
        )
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun HistoryBottomSheet(
    messages: List<ChatMessage>,
    onClear: () -> Unit,
    onDismiss: () -> Unit
) {
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = sheetState,
        containerColor = KainColors.DeepNavy,
        contentColor = KainColors.IceText,
        scrimColor = Color.Black.copy(alpha = 0.65f)
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .navigationBarsPadding()
                .padding(horizontal = 20.dp)
                .padding(bottom = 24.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Text(
                    text = "Beszélgetési előzmények",
                    fontSize = 18.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = KainColors.IceText
                )
                if (messages.isNotEmpty()) {
                    IconButton(onClick = onClear) {
                        Icon(
                            imageVector = Icons.Rounded.DeleteOutline,
                            contentDescription = "Előzmények törlése",
                            tint = KainColors.MutedBlueGray
                        )
                    }
                }
            }

            Spacer(modifier = Modifier.height(12.dp))

            if (messages.isEmpty()) {
                Text(
                    text = "Még nincs rögzített beszélgetés.",
                    color = KainColors.MutedBlueGray,
                    fontSize = 14.sp,
                    modifier = Modifier.padding(vertical = 24.dp)
                )
            } else {
                LazyColumn(
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .weight(1f, fill = false)
                ) {
                    items(messages, key = { it.id }) { msg ->
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .background(
                                    if (msg.isUser) Color(0xFF0A1F3D) else KainColors.PanelDark,
                                    RoundedCornerShape(14.dp)
                                )
                                .padding(horizontal = 14.dp, vertical = 10.dp)
                        ) {
                            val label = if (msg.isUser) "Te" else (msg.sourceTag ?: "KAIN")
                            Text(
                                text = label,
                                color = if (msg.isUser) KainColors.NeonCyan else KainColors.MutedBlueGray,
                                fontSize = 11.sp,
                                fontWeight = FontWeight.Medium
                            )
                            Spacer(modifier = Modifier.height(4.dp))
                            Text(
                                text = msg.text,
                                color = KainColors.IceText,
                                fontSize = 14.sp,
                                lineHeight = 20.sp
                            )
                        }
                    }
                }
            }
        }
    }
}
