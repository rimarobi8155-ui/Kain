package com.kain.assistant.ui.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import com.kain.assistant.model.AiConfig
import com.kain.assistant.ui.theme.HudCyanPrimary
import com.kain.assistant.ui.theme.HudSurfaceDark
import com.kain.assistant.ui.theme.HudSurfaceVariant
import com.kain.assistant.ui.theme.HudTextPrimary
import com.kain.assistant.ui.theme.HudTextSecondary

@Composable
fun AiConfigDialog(
    currentConfig: AiConfig,
    onDismiss: () -> Unit,
    onSave: (AiConfig) -> Unit
) {
    var baseUrl by remember { mutableStateOf(currentConfig.baseUrl) }
    var apiKey by remember { mutableStateOf(currentConfig.apiKey) }
    var model by remember { mutableStateOf(currentConfig.model) }
    var systemPrompt by remember { mutableStateOf(currentConfig.systemPrompt) }

    Dialog(onDismissRequest = onDismiss) {
        Surface(
            shape = RoundedCornerShape(18.dp),
            color = HudSurfaceDark,
            border = BorderStroke(1.5.dp, HudCyanPrimary.copy(alpha = 0.5f)),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(
                modifier = Modifier
                    .padding(20.dp)
                    .verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                Text(
                    text = "KAIN // AI VÉGPONT KONFIGURÁCIÓ",
                    color = HudCyanPrimary,
                    fontFamily = FontFamily.Monospace,
                    fontWeight = FontWeight.Bold,
                    fontSize = 14.sp,
                    letterSpacing = 1.sp
                )

                Text(
                    text = "Add meg bármely OpenAI-kompatibilis API adatait (OpenAI, OpenRouter, Groq, helyi Ollama stb.).",
                    color = HudTextSecondary,
                    fontSize = 12.sp
                )

                HudConfigField(
                    label = "API Base URL",
                    value = baseUrl,
                    onValueChange = { baseUrl = it },
                    placeholder = "https://openai.com"
                )

                HudConfigField(
                    label = "API Kulcs (Bearer Token)",
                    value = apiKey,
                    onValueChange = { apiKey = it },
                    placeholder = "sk-...",
                    isSecret = true
                )

                HudConfigField(
                    label = "Modell neve",
                    value = model,
                    onValueChange = { model = it },
                    placeholder = "gpt-4o-mini"
                )

                HudConfigField(
                    label = "Rendszerutasítás (System Prompt)",
                    value = systemPrompt,
                    onValueChange = { systemPrompt = it },
                    placeholder = "KAIN személyiség leírása...",
                    singleLine = false
                )

                Spacer(modifier = Modifier.height(4.dp))

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.End
                ) {
                    OutlinedButton(
                        onClick = onDismiss,
                        border = BorderStroke(1.dp, HudTextSecondary.copy(alpha = 0.4f))
                    ) {
                        Text("Mégse", color = HudTextSecondary)
                    }
                    Spacer(modifier = Modifier.padding(horizontal = 6.dp))
                    Button(
                        onClick = {
                            onSave(
                                AiConfig(
                                    baseUrl = baseUrl,
                                    apiKey = apiKey,
                                    model = model,
                                    systemPrompt = systemPrompt
                                )
                            )
                        },
                        colors = ButtonDefaults.buttonColors(
                            containerColor = HudCyanPrimary,
                            contentColor = Color(0xFF001F26)
                        )
                    ) {
                        Text("Mentés", fontWeight = FontWeight.Bold)
                    }
                }
            }
        }
    }
}

@Composable
private fun HudConfigField(
    label: String,
    value: String,
    onValueChange: (String) -> Unit,
    placeholder: String,
    isSecret: Boolean = false,
    singleLine: Boolean = true
) {
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Text(
            text = label,
            color = HudTextSecondary,
            fontSize = 11.sp,
            fontFamily = FontFamily.Monospace
        )
        OutlinedTextField(
            value = value,
            onValueChange = onValueChange,
            modifier = Modifier.fillMaxWidth(),
            singleLine = singleLine,
            minLines = if (singleLine) 1 else 3,
            visualTransformation = if (isSecret) PasswordVisualTransformation() else androidx.compose.ui.text.input.VisualTransformation.None,
            placeholder = {
                Text(
                    text = placeholder,
                    color = HudTextSecondary.copy(alpha = 0.5f),
                    fontSize = 13.sp
                )
            },
            shape = RoundedCornerShape(10.dp),
            colors = OutlinedTextFieldDefaults.colors(
                focusedBorderColor = HudCyanPrimary,
                unfocusedBorderColor = HudCyanPrimary.copy(alpha = 0.3f),
                focusedContainerColor = HudSurfaceVariant,
                unfocusedContainerColor = HudSurfaceVariant.copy(alpha = 0.6f),
                focusedTextColor = HudTextPrimary,
                unfocusedTextColor = HudTextPrimary,
                cursorColor = HudCyanPrimary
            )
        )
    }
}
