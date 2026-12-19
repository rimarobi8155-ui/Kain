package com.kain.assistant.ui

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.kain.assistant.ai.AiEngine
import com.kain.assistant.model.AiConfig
import com.kain.assistant.model.AssistantState
import com.kain.assistant.model.ChatMessage
import com.kain.assistant.model.KainUiState
import com.kain.assistant.model.MessageSender
import com.kain.assistant.voice.KainSpeechManager
import com.kain.assistant.voice.KainTtsManager
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

class KainViewModel(application: Application) : AndroidViewModel(application) {

    private val aiEngine = AiEngine(application)

    private val _uiState = MutableStateFlow(
        KainUiState(
            aiConfig = aiEngine.loadConfig(),
            messages = listOf(
                ChatMessage(
                    text = "KAIN rendszer online. Érintsd meg a központi magot a hangvezérléshez, vagy írj parancsot.",
                    sender = MessageSender.KAIN
                )
            )
        )
    )
    val uiState: StateFlow<KainUiState> = _uiState.asStateFlow()

    private val ttsManager = KainTtsManager(
        context = application,
        onSpeakingStarted = {
            _uiState.update {
                it.copy(
                    assistantState = AssistantState.SPEAKING,
                    statusNote = "VÁLASZ FELOLVASÁSA..."
                )
            }
        },
        onSpeakingFinished = {
            _uiState.update {
                if (it.assistantState == AssistantState.SPEAKING) {
                    it.copy(
                        assistantState = AssistantState.IDLE,
                        statusNote = "RENDSZER KÉSZENLÉTBEN"
                    )
                } else it
            }
        }
    )

    private val speechManager = KainSpeechManager(
        context = application,
        onReadyForSpeech = {
            _uiState.update {
                it.copy(
                    assistantState = AssistantState.LISTENING,
                    liveTranscript = "",
                    statusNote = "HALLGATLAK..."
                )
            }
        },
        onPartialResult = { partial ->
            _uiState.update { it.copy(liveTranscript = partial) }
        },
        onFinalResult = { finalText ->
            _uiState.update { it.copy(liveTranscript = "") }
            processUserQuery(finalText)
        },
        onRmsChanged = { rms ->
            _uiState.update { it.copy(rmsLevel = rms) }
        },
        onError = { errorMsg ->
            _uiState.update {
                it.copy(
                    assistantState = AssistantState.IDLE,
                    liveTranscript = "",
                    rmsLevel = 0f,
                    statusNote = errorMsg
                )
            }
        }
    )

    fun updateMicPermission(granted: Boolean) {
        _uiState.update { it.copy(hasMicPermission = granted) }
    }

    fun onCoreMicTapped(onRequestPermission: () -> Unit) {
        when (_uiState.value.assistantState) {
            AssistantState.IDLE -> {
                if (!_uiState.value.hasMicPermission) {
                    onRequestPermission()
                    return
                }
                ttsManager.stop()
                speechManager.startListening()
            }
            AssistantState.LISTENING -> {
                speechManager.stopListening()
                _uiState.update {
                    it.copy(
                        assistantState = AssistantState.IDLE,
                        liveTranscript = "",
                        statusNote = "LEÁLLÍTVA"
                    )
                }
            }
            AssistantState.SPEAKING -> {
                ttsManager.stop()
            }
            AssistantState.PROCESSING -> Unit
        }
    }

    fun sendTextCommand(text: String) {
        val clean = text.trim()
        if (clean.isEmpty()) return
        if (_uiState.value.assistantState == AssistantState.LISTENING) {
            speechManager.stopListening()
        }
        ttsManager.stop()
        processUserQuery(clean)
    }

    private fun processUserQuery(userText: String) {
        val userMessage = ChatMessage(text = userText, sender = MessageSender.USER)

        _uiState.update {
            it.copy(
                assistantState = AssistantState.PROCESSING,
                messages = it.messages + userMessage,
                statusNote = "FELDOLGOZÁS..."
            )
        }

        viewModelScope.launch {
            val currentState = _uiState.value
            val replyText = aiEngine.generateReply(
                userText = userText,
                history = currentState.messages,
                config = currentState.aiConfig
            )

            val kainMessage = ChatMessage(text = replyText, sender = MessageSender.KAIN)

            _uiState.update {
                it.copy(
                    messages = it.messages + kainMessage,
                    assistantState = if (it.autoSpeak) AssistantState.SPEAKING else AssistantState.IDLE,
                    statusNote = if (it.autoSpeak) "VÁLASZ FELOLVASÁSA..." else "RENDSZER KÉSZENLÉTBEN"
                )
            }

            if (_uiState.value.autoSpeak) {
                ttsManager.speak(replyText)
            }
        }
    }

    fun toggleAutoSpeak() {
        val next = !_uiState.value.autoSpeak
        if (!next) {
            ttsManager.stop()
        }
        _uiState.update { it.copy(autoSpeak = next) }
    }

    fun openConfigDialog() {
        _uiState.update { it.copy(showConfigDialog = true) }
    }

    fun dismissConfigDialog() {
        _uiState.update { it.copy(showConfigDialog = false) }
    }

    fun saveAiConfig(config: AiConfig) {
        aiEngine.saveConfig(config)
        _uiState.update {
            it.copy(
                aiConfig = config,
                showConfigDialog = false,
                statusNote = if (config.isConfigured) "AI VÉGPONT CSATLAKOZTATVA" else "HELYI MÓD AKTÍV"
            )
        }
    }

    fun clearHistory() {
        _uiState.update {
            it.copy(
                messages = emptyList(),
                statusNote = "NAPLÓ TÖRÖLVE"
            )
        }
    }

    override fun onCleared() {
        speechManager.destroy()
        ttsManager.shutdown()
        super.onCleared()
    }
}
