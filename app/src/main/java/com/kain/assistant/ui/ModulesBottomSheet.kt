package com.kain.assistant.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.kain.assistant.core.model.SkillInfo
import com.kain.assistant.ui.theme.KainColors

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ModulesBottomSheet(
    skills: List<SkillInfo>,
    apiKey: String,
    isAccessibilityConnected: Boolean,
    accessibilityStatusMessage: String,
    onOpenAccessibilitySettings: () -> Unit,
    onToggleSkill: (skillId: String, enabled: Boolean) -> Unit,
    onApiKeySave: (String) -> Unit,
    onDismiss: () -> Unit
) {
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    var keyDraft by remember(apiKey) { mutableStateOf(apiKey) }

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
            Text(
                text = "Telepített modulok",
                color = KainColors.IceText,
                fontSize = 20.sp,
                fontWeight = FontWeight.SemiBold
            )
            Spacer(modifier = Modifier.height(4.dp))
            Text(
                text = "Kapcsold ki vagy be a helyi KAIN képességeket.",
                color = KainColors.MutedBlueGray,
                fontSize = 13.sp
            )

            Spacer(modifier = Modifier.height(16.dp))

            LazyColumn(
                modifier = Modifier
                    .fillMaxWidth()
                    .weight(1f, fill = false),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                items(skills, key = { it.id }) { skill ->
                    SkillModuleRow(
                        skill = skill,
                        onToggle = { enabled -> onToggleSkill(skill.id, enabled) }
                    )
                }
            }

            Spacer(modifier = Modifier.height(18.dp))
            HorizontalDivider(color = KainColors.NeonCyan.copy(alpha = 0.14f))
            Spacer(modifier = Modifier.height(14.dp))

            // Kisegítő lehetőségek (AccessibilityService) híd státusz és beállítás
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(KainColors.PanelDark, RoundedCornerShape(14.dp))
                    .border(
                        width = 1.dp,
                        color = if (isAccessibilityConnected) {
                            KainColors.NeonCyan.copy(alpha = 0.35f)
                        } else {
                            KainColors.MutedBlueGray.copy(alpha = 0.22f)
                        },
                        shape = RoundedCornerShape(14.dp)
                    )
                    .padding(horizontal = 14.dp, vertical = 12.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = "Kisegítő lehetőségek híd",
                        color = KainColors.IceText,
                        fontSize = 14.sp,
                        fontWeight = FontWeight.Medium
                    )
                    Spacer(modifier = Modifier.height(2.dp))
                    Text(
                        text = if (isAccessibilityConnected) {
                            "Csatlakozva · érintési műveletek jóváhagyás után futnak"
                        } else {
                            accessibilityStatusMessage
                        },
                        color = if (isAccessibilityConnected) {
                            KainColors.NeonCyan.copy(alpha = 0.85f)
                        } else {
                            KainColors.MutedBlueGray
                        },
                        fontSize = 11.sp,
                        lineHeight = 15.sp
                    )
                }

                Button(
                    onClick = onOpenAccessibilitySettings,
                    colors = ButtonDefaults.buttonColors(
                        containerColor = if (isAccessibilityConnected) KainColors.DeepNavy else KainColors.NeonCyan,
                        contentColor = if (isAccessibilityConnected) KainColors.NeonCyan else KainColors.VoidBlack
                    ),
                    shape = RoundedCornerShape(10.dp)
                ) {
                    Text(
                        text = if (isAccessibilityConnected) "Kezelés" else "Engedélyezés",
                        fontSize = 12.sp,
                        fontWeight = FontWeight.SemiBold
                    )
                }
            }

            Spacer(modifier = Modifier.height(18.dp))
            HorizontalDivider(color = KainColors.NeonCyan.copy(alpha = 0.14f))
            Spacer(modifier = Modifier.height(14.dp))

            Text(
                text = "Felhős AI kapcsolat (opcionális)",
                color = KainColors.IceText,
                fontSize = 15.sp,
                fontWeight = FontWeight.Medium
            )
            Spacer(modifier = Modifier.height(4.dp))
            Text(
                text = "Üresen hagyva KAIN a helyi modulokkal és az offline válasszal működik. Éles publikáláskor ajánlott saját backend proxy mögé helyezni.",
                color = KainColors.MutedBlueGray,
                fontSize = 12.sp,
                lineHeight = 17.sp
            )

            Spacer(modifier = Modifier.height(12.dp))

            OutlinedTextField(
                value = keyDraft,
                onValueChange = { keyDraft = it },
                singleLine = true,
                label = { Text("Gemini API kulcs") },
                visualTransformation = PasswordVisualTransformation(),
                colors = OutlinedTextFieldDefaults.colors(
                    focusedBorderColor = KainColors.NeonCyan,
                    unfocusedBorderColor = KainColors.MutedBlueGray.copy(alpha = 0.4f),
                    focusedLabelColor = KainColors.NeonCyan,
                    unfocusedLabelColor = KainColors.MutedBlueGray,
                    focusedTextColor = KainColors.IceText,
                    unfocusedTextColor = KainColors.IceText,
                    cursorColor = KainColors.NeonCyan
                ),
                shape = RoundedCornerShape(12.dp),
                modifier = Modifier.fillMaxWidth()
            )

            Spacer(modifier = Modifier.height(12.dp))

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Button(
                    onClick = {
                        onApiKeySave(keyDraft.trim())
                        onDismiss()
                    },
                    colors = ButtonDefaults.buttonColors(
                        containerColor = KainColors.NeonCyan,
                        contentColor = KainColors.VoidBlack
                    ),
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier.weight(1f)
                ) {
                    Text(
                        text = "Mentés",
                        fontWeight = FontWeight.SemiBold
                    )
                }
            }
        }
    }
}

@Composable
private fun SkillModuleRow(
    skill: SkillInfo,
    onToggle: (Boolean) -> Unit
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .background(KainColors.PanelDark, RoundedCornerShape(14.dp))
            .border(
                width = 1.dp,
                color = if (skill.isEnabled) {
                    KainColors.NeonCyan.copy(alpha = 0.28f)
                } else {
                    KainColors.MutedBlueGray.copy(alpha = 0.16f)
                },
                shape = RoundedCornerShape(14.dp)
            )
            .padding(horizontal = 14.dp, vertical = 12.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Column(modifier = Modifier.weight(1f)) {
            Text(
                text = skill.name,
                color = KainColors.IceText,
                fontSize = 15.sp,
                fontWeight = FontWeight.Medium
            )
            Spacer(modifier = Modifier.height(2.dp))
            Text(
                text = skill.description,
                color = KainColors.MutedBlueGray,
                fontSize = 12.sp,
                lineHeight = 16.sp
            )
            Spacer(modifier = Modifier.height(4.dp))
            Text(
                text = "Példa: ${skill.exampleCommand}",
                color = KainColors.NeonCyan.copy(alpha = 0.78f),
                fontSize = 11.sp
            )
        }

        Switch(
            checked = skill.isEnabled,
            onCheckedChange = onToggle,
            colors = SwitchDefaults.colors(
                checkedThumbColor = KainColors.VoidBlack,
                checkedTrackColor = KainColors.NeonCyan,
                uncheckedThumbColor = KainColors.MutedBlueGray,
                uncheckedTrackColor = KainColors.VoidBlack
            )
        )
    }
}
