package com.kain.assistant.ai

import android.content.Context
import com.kain.assistant.model.AiConfig
import com.kain.assistant.model.ChatMessage
import com.kain.assistant.model.MessageSender
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedReader
import java.io.InputStreamReader
import java.io.OutputStreamWriter
import java.net.HttpURLConnection
import java.net.URL
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

class AiEngine(context: Context) {

    private val prefs = context.getSharedPreferences("kain_ai_prefs", Context.MODE_PRIVATE)

    fun loadConfig(): AiConfig {
        val default = AiConfig()
        return AiConfig(
            baseUrl = prefs.getString("base_url", default.baseUrl) ?: default.baseUrl,
            apiKey = prefs.getString("api_key", default.apiKey) ?: default.apiKey,
            model = prefs.getString("model", default.model) ?: default.model,
            systemPrompt = prefs.getString("system_prompt", default.systemPrompt) ?: default.systemPrompt
        )
    }

    fun saveConfig(config: AiConfig) {
        prefs.edit()
            .putString("base_url", config.baseUrl.trim())
            .putString("api_key", config.apiKey.trim())
            .putString("model", config.model.trim())
            .putString("system_prompt", config.systemPrompt.trim())
            .apply()
    }

    suspend fun generateReply(
        userText: String,
        history: List<ChatMessage>,
        config: AiConfig
    ): String = withContext(Dispatchers.IO) {
        val normalized = userText.trim().lowercase(Locale("hu", "HU"))

        if (!config.isConfigured) {
            return@withContext handleBuiltInCommand(normalized)
                ?: "Nincs csatlakoztatva külső AI modell. Érintsd meg a jobb felső sarokban az AI API gombot, add meg az API kulcsodat, vagy próbáld a beépített parancsokat: idő, dátum, állapot, súgó."
        }

        try {
            callOpenAiCompatibleApi(userText, history, config)
        } catch (e: Exception) {
            val detail = e.message?.take(140) ?: "Ismeretlen hálózati hiba"
            "Kommunikációs hiba az AI végponttal: $detail"
        }
    }

    private fun handleBuiltInCommand(normalized: String): String? {
        return when {
            normalized.contains("hány óra") || normalized == "idő" || normalized.contains("mennyi az idő") -> {
                val time = SimpleDateFormat("HH:mm", Locale("hu", "HU")).format(Date())
                "A pontos idő $time."
            }
            normalized.contains("milyen nap") || normalized.contains("dátum") || normalized.contains("hányadika") -> {
                val date = SimpleDateFormat("yyyy. MMMM d., EEEE", Locale("hu", "HU")).format(Date())
                "Ma $date van."
            }
            normalized.contains("állapot") || normalized.contains("diagnosztika") || normalized.contains("rendszer") -> {
                "Minden helyi hang- és szenzormodul aktív. Külső nyelvi modell jelenleg nincs csatlakoztatva."
            }
            normalized.contains("súgó") || normalized.contains("mit tudsz") || normalized.contains("parancsok") -> {
                "Helyi módban tudom közölni a pontos időt, a dátumot és a rendszer állapotát. Teljes intelligens beszélgetéshez csatlakoztass egy OpenAI-kompatibilis API kulcsot a beállításokban."
            }
            else -> null
        }
    }

    private fun callOpenAiCompatibleApi(
        userText: String,
        history: List<ChatMessage>,
        config: AiConfig
    ): String {
        val cleanBase = config.baseUrl.trimEnd('/')
        val endpoint = if (cleanBase.endsWith("/chat/completions")) {
            cleanBase
        } else {
            "$cleanBase/chat/completions"
        }

        val url = URL(endpoint)
        val connection = (url.openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            connectTimeout = 15000
            readTimeout = 30000
            doOutput = true
            setRequestProperty("Content-Type", "application/json; charset=UTF-8")
            setRequestProperty("Authorization", "Bearer ${config.apiKey.trim()}")
        }

        val messagesJson = JSONArray()
        if (config.systemPrompt.isNotBlank()) {
            messagesJson.put(
                JSONObject()
                    .put("role", "system")
                    .put("content", config.systemPrompt)
            )
        }

        history.takeLast(8).forEach { msg ->
            val role = if (msg.sender == MessageSender.USER) "user" else "assistant"
            messagesJson.put(
                JSONObject()
                    .put("role", role)
                    .put("content", msg.text)
            )
        }

        if (history.lastOrNull()?.text != userText) {
            messagesJson.put(
                JSONObject()
                    .put("role", "user")
                    .put("content", userText)
            )
        }

        val payload = JSONObject()
            .put("model", config.model.ifBlank { "gpt-4o-mini" })
            .put("messages", messagesJson)
            .put("temperature", 0.6)

        OutputStreamWriter(connection.outputStream, Charsets.UTF_8).use { writer ->
            writer.write(payload.toString())
            writer.flush()
        }

        val code = connection.responseCode
        val stream = if (code in 200..299) connection.inputStream else connection.errorStream
        val responseBody = BufferedReader(InputStreamReader(stream, Charsets.UTF_8)).use { it.readText() }

        if (code !in 200..299) {
            throw IllegalStateException("HTTP $code: $responseBody")
        }

        val root = JSONObject(responseBody)
        val choices = root.getJSONArray("choices")
        if (choices.length() == 0) {
            throw IllegalStateException("Üres válasz érkezett a modelltől.")
        }

        val messageObj = choices.getJSONObject(0).getJSONObject("message")
        return messageObj.getString("content").trim()
    }
}
