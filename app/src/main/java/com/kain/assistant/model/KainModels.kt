package com.kain.assistant.model

import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.UUID

enum class AssistantState {
    IDLE,
    LISTENING,
    PROCESSING,
    SPEAKING
}

enum class MessageSender {
    USER,
    KAIN
}

data class ChatMessage(
    val id: String = UUID.randomUUID().toString(),
    val text: String,
    val sender: MessageSender,
    val timestamp: String = SimpleDateFormat("HH:mm", Locale.getDefault()).format(Date())
)

data class AiConfig(
    val baseUrl: String = "https://openai.com",
    val apiKey: String = "",
    val model: String = "gpt-4o-mini",
    val systemPrompt: String = "Te vagy KAIN, egy segítőkész, lényegretörő, intelligens személyes magyar hangasszisztens. Válaszolj röviden, természetesen, érthetően magyar nyelven, felesleges körítés nélkül."
) {
    val isConfigured: Boolean
        get() = apiKey.isNotBlank() && baseUrl.isNotBlank()
}

data class KainUiState(
    val assistantState: AssistantState = AssistantState.IDLE,
    val liveTranscript: String = "",
    val rmsLevel: Float = 0f,
    val messages: List<ChatMessage> = emptyList(),
    val autoSpeak: Boolean = true,
    val hasMicPermission: Boolean = false,
    val showConfigDialog: Boolean = false,
    val aiConfig: AiConfig = AiConfig(),
    val statusNote: String = "RENDSZER KÉSZENLÉTBEN"
)
