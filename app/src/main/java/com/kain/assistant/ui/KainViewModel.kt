package com.kain.assistant.ui.main

import android.app.Application
import android.content.Context
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.kain.assistant.core.ai.HybridAiBrain
import com.kain.assistant.core.automation.AutomationCommand
import com.kain.assistant.core.automation.KainAccessibilityService
import com.kain.assistant.core.automation.PendingAutomationRequest
import com.kain.assistant.core.automation.ScrollDirection
import com.kain.assistant.core.model.AssistantState
import com.kain.assistant.core.model.ChatMessage
import com.kain.assistant.core.model.KainUiState
import com.kain.assistant.core.skills.SkillRegistry
import com.kain.assistant.core.voice.AndroidSpeechInputManager
import com.kain.assistant.core.voice.AndroidTtsOutputManager
import com.kain.assistant.core.voice.SpeechEvent
import com.kain.assistant.skills.builtin.DeviceStatusSkill
import com.kain.assistant.skills.builtin.IdentitySkill
import com.kain.assistant.skills.builtin.TimeDateSkill
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import java.util.Locale

class KainViewModel(application: Application) : AndroidViewModel(application) {

    private val prefs = application.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    private val skillRegistry = SkillRegistry(
        initialSkills = listOf(
            TimeDateSkill(),
            DeviceStatusSkill(),
            IdentitySkill()
        )
    )

    private val aiBrain = HybridAiBrain(
        appContext = application.applicationContext,
        skillRegistry = skillRegistry
    )

    private val speechInput = AndroidSpeechInputManager(application.applicationContext)
    private val ttsOutput = AndroidTtsOutputManager(application.applicationContext)

    private var listenJob: Job? = null
    private var processJob: Job? = null

    private val _uiState = MutableStateFlow(KainUiState())
    val uiState: StateFlow<KainUiState> = _uiState.asStateFlow()

    // Kisegítő lehetőségek (AccessibilityService) híd állapotai
    val isAccessibilityConnected: StateFlow<Boolean> = KainAccessibilityService.isConnected
    val pendingAutomation: StateFlow<PendingAutomationRequest?> = KainAccessibilityService.pendingRequest
    val accessibilityStatusMessage: StateFlow<String> = KainAccessibilityService.lastStatusMessage

    init {
        val savedKey = prefs.getString(KEY_GEMINI_API, "") ?: ""
        val disabledSet = prefs.getStringSet(KEY_DISABLED_SKILLS, emptySet()) ?: emptySet()
        disabledSet.forEach { id -> skillRegistry.setSkillEnabled(id, false) }
        aiBrain.apiKey = savedKey

        KainAccessibilityService.refreshConnectionState()

        _uiState.update {
            it.copy(
                geminiApiKey = savedKey,
                installedSkills = skillRegistry.getSkillInfos()
            )
        }
    }

    fun onMicClicked() {
        when (_uiState.value.assistantState) {
            AssistantState.LISTENING -> stopListening()
            AssistantState.SPEAKING -> {
                ttsOutput.stop()
                _uiState.update {
                    it.copy(
                        assistantState = AssistantState.IDLE,
                        audioAmplitude = 0f
                    )
                }
            }
            AssistantState.THINKING -> Unit
            AssistantState.IDLE, AssistantState.ERROR -> startListening()
        }
    }

    fun onPermissionDenied() {
        _uiState.update {
            it.copy(
                assistantState = AssistantState.ERROR,
                errorMessage = "A hangvezérléshez mikrofon engedély szükséges.",
                lastAssistantMessage = "Engedélyezd a mikrofont a hangalapú kommunikációhoz, vagy használd a szöveges bevitelt."
            )
        }
    }

    private fun startListening() {
        ttsOutput.stop()
        listenJob?.cancel()

        _uiState.update {
            it.copy(
                assistantState = AssistantState.LISTENING,
                partialTranscript = "",
                audioAmplitude = 0f,
                errorMessage = null
            )
        }

        listenJob = viewModelScope.launch {
            speechInput.listenHungarian().collect { event ->
                when (event) {
                    is SpeechEvent.Ready -> {
                        _uiState.update { it.copy(assistantState = AssistantState.LISTENING) }
                    }
                    is SpeechEvent.RmsChanged -> {
                        _uiState.update { it.copy(audioAmplitude = event.normalizedLevel) }
                    }
                    is SpeechEvent.PartialResult -> {
                        _uiState.update { it.copy(partialTranscript = event.text) }
                    }
                    is SpeechEvent.FinalResult -> {
                        _uiState.update {
                            it.copy(
                                partialTranscript = "",
                                audioAmplitude = 0f
                            )
                        }
                        processUserPrompt(event.text)
                    }
                    is SpeechEvent.Error -> {
                        _uiState.update {
                            it.copy(
                                assistantState = AssistantState.ERROR,
                                audioAmplitude = 0f,
                                partialTranscript = "",
                                errorMessage = event.message
                            )
                        }
                    }
                }
            }
        }
    }

    private fun stopListening() {
        speechInput.stopListening()
        listenJob?.cancel()
        listenJob = null
        _uiState.update {
            it.copy(
                assistantState = AssistantState.IDLE,
                audioAmplitude = 0f,
                partialTranscript = ""
            )
        }
    }

    fun submitTextQuery(rawText: String) {
        val cleaned = rawText.trim()
        if (cleaned.isEmpty()) return
        stopListening()
        ttsOutput.stop()
        processUserPrompt(cleaned)
    }

    private fun processUserPrompt(prompt: String) {
        processJob?.cancel()

        val normalized = prompt.lowercase(Locale.forLanguageTag("hu-HU"))
        // Példa hang/szöveg alapú automatizmus kérésre -> csak jóváhagyási sorba kerül
        if (normalized.contains("görgess le") || normalized.contains("görgetés le")) {
            KainAccessibilityService.enqueueForApproval(
                command = AutomationCommand.Scroll(ScrollDirection.DOWN),
                source = "Hangparancs"
            )
            _uiState.update {
                it.copy(
                    assistantState = AssistantState.IDLE,
                    lastUserMessage = prompt,
                    lastAssistantMessage = "Görgetési műveletet készítettem elő. Kattints az „Engedélyezem a műveletet” gombra a végrehajtáshoz."
                )
            }
            return
        }
        if (normalized.contains("görgess fel") || normalized.contains("görgetés fel")) {
            KainAccessibilityService.enqueueForApproval(
                command = AutomationCommand.Scroll(ScrollDirection.UP),
                source = "Hangparancs"
            )
            _uiState.update {
                it.copy(
                    assistantState = AssistantState.IDLE,
                    lastUserMessage = prompt,
                    lastAssistantMessage = "Felfelé görgetési műveletet készítettem elő. Hagyd jóvá a végrehajtáshoz."
                )
            }
            return
        }

        val userMessage = ChatMessage(
            id = System.currentTimeMillis(),
            isUser = true,
            text = prompt
        )

        _uiState.update {
            it.copy(
                assistantState = AssistantState.THINKING,
                lastUserMessage = prompt,
                errorMessage = null,
                history = (it.history + userMessage).takeLast(MAX_HISTORY)
            )
        }

        processJob = viewModelScope.launch {
            val response = aiBrain.processInput(prompt)
            val assistantMessage = ChatMessage(
                id = System.currentTimeMillis() + 1,
                isUser = false,
                text = response.text,
                sourceTag = response.sourceTag
            )

            _uiState.update {
                it.copy(
                    assistantState = AssistantState.SPEAKING,
                    lastAssistantMessage = response.text,
                    history = (it.history + assistantMessage).takeLast(MAX_HISTORY)
                )
            }

            ttsOutput.speak(
                text = response.text,
                onStart = {
                    viewModelScope.launch {
                        _uiState.update { it.copy(assistantState = AssistantState.SPEAKING) }
                    }
                },
                onDone = {
                    viewModelScope.launch {
                        _uiState.update {
                            if (it.assistantState == AssistantState.SPEAKING) {
                                it.copy(assistantState = AssistantState.IDLE, audioAmplitude = 0f)
                            } else {
                                it
                            }
                        }
                    }
                }
            )
        }
    }

    fun approvePendingAutomation(requestId: String) {
        KainAccessibilityService.approveAndExecute(requestId) { success, message ->
            viewModelScope.launch {
                _uiState.update {
                    it.copy(
                        assistantState = if (success) AssistantState.IDLE else AssistantState.ERROR,
                        lastAssistantMessage = message,
                        errorMessage = if (success) null else message
                    )
                }
            }
        }
    }

    fun cancelPendingAutomation(requestId: String) {
        KainAccessibilityService.cancelPending(requestId)
        _uiState.update {
            it.copy(
                assistantState = AssistantState.IDLE,
                lastAssistantMessage = "A kért képernyőműveletet elutasítottad."
            )
        }
    }

    fun openAccessibilitySettings() {
        KainAccessibilityService.openAccessibilitySettings(getApplication())
    }

    fun refreshAccessibilityStatus() {
        KainAccessibilityService.refreshConnectionState()
    }

    fun toggleSkill(skillId: String, enabled: Boolean) {
        skillRegistry.setSkillEnabled(skillId, enabled)
        val updated = skillRegistry.getSkillInfos()
        val disabledIds = updated.filterNot { it.isEnabled }.map { it.id }.toSet()
        prefs.edit().putStringSet(KEY_DISABLED_SKILLS, disabledIds).apply()
        _uiState.update { it.copy(installedSkills = updated) }
    }

    fun updateApiKey(newKey: String) {
        val trimmed = newKey.trim()
        aiBrain.apiKey = trimmed
        prefs.edit().putString(KEY_GEMINI_API, trimmed).apply()
        _uiState.update { it.copy(geminiApiKey = trimmed) }
    }

    fun clearHistory() {
        _uiState.update {
            it.copy(
                history = emptyList(),
                lastUserMessage = "",
                lastAssistantMessage = "Az előzmények törölve. Miben segíthetek?"
            )
        }
    }

    fun dismissError() {
        _uiState.update {
            it.copy(
                assistantState = AssistantState.IDLE,
                errorMessage = null
            )
        }
    }

    override fun onCleared() {
        listenJob?.cancel()
        processJob?.cancel()
        speechInput.stopListening()
        ttsOutput.shutdown()
        super.onCleared()
    }

    private companion object {
        const val PREFS_NAME = "kain_prefs"
        const val KEY_GEMINI_API = "gemini_api_key"
        const val KEY_DISABLED_SKILLS = "disabled_skills"
        const val MAX_HISTORY = 40
    }
}
