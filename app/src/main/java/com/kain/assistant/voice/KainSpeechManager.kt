package com.kain.assistant.voice

import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer

class KainSpeechManager(
    context: Context,
    private val onReadyForSpeech: () -> Unit,
    private val onPartialResult: (String) -> Unit,
    private val onFinalResult: (String) -> Unit,
    private val onRmsChanged: (Float) -> Unit,
    private val onError: (String) -> Unit
) {
    private val appContext = context.applicationContext
    private var speechRecognizer: SpeechRecognizer? = null
    private var isListening = false

    val isAvailable: Boolean
        get() = SpeechRecognizer.isRecognitionAvailable(appContext)

    fun startListening() {
        if (!isAvailable) {
            onError("A beszédfelismerő szolgáltatás nem érhető el ezen az eszközön.")
            return
        }

        stopListening()

        try {
            val recognizer = SpeechRecognizer.createSpeechRecognizer(appContext)
            recognizer.setRecognitionListener(object : RecognitionListener {
                override fun onReadyForSpeech(params: Bundle?) {
                    isListening = true
                    onReadyForSpeech()
                }

                override fun onBeginningOfSpeech() {}

                override fun onRmsChanged(rmsdB: Float) {
                    val normalized = ((rmsdB + 2f) / 12f).coerceIn(0f, 1f)
                    onRmsChanged(normalized)
                }

                override fun onBufferReceived(buffer: ByteArray?) {}

                override fun onEndOfSpeech() {
                    isListening = false
                    onRmsChanged(0f)
                }

                override fun onError(error: Int) {
                    isListening = false
                    onRmsChanged(0f)
                    onError(mapErrorCode(error))
                }

                override fun onResults(results: Bundle?) {
                    isListening = false
                    onRmsChanged(0f)
                    val matches = results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                    val text = matches?.firstOrNull()?.trim().orEmpty()
                    if (text.isNotEmpty()) {
                        onFinalResult(text)
                    } else {
                        onError("Nem sikerült felismerni a beszédet.")
                    }
                }

                override fun onPartialResults(partialResults: Bundle?) {
                    val matches = partialResults?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                    val text = matches?.firstOrNull()?.trim().orEmpty()
                    if (text.isNotEmpty()) {
                        onPartialResult(text)
                    }
                }

                override fun onEvent(eventType: Int, params: Bundle?) {}
            })

            val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
                putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                putExtra(RecognizerIntent.EXTRA_LANGUAGE, "hu-HU")
                putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, "hu-HU")
                putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
                putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1)
            }

            speechRecognizer = recognizer
            recognizer.startListening(intent)
        } catch (e: Exception) {
            isListening = false
            onError("Mikrofon indítási hiba: ${e.message ?: "Ismeretlen hiba"}")
        }
    }

    fun stopListening() {
        isListening = false
        onRmsChanged(0f)
        try {
            speechRecognizer?.stopListening()
            speechRecognizer?.cancel()
            speechRecognizer?.destroy()
        } catch (_: Exception) {
        } finally {
            speechRecognizer = null
        }
    }

    fun destroy() {
        stopListening()
    }

    private fun mapErrorCode(code: Int): String = when (code) {
        SpeechRecognizer.ERROR_AUDIO -> "Hangrögzítési hiba történt."
        SpeechRecognizer.ERROR_CLIENT -> "Kliens oldali beszédfelismerési hiba."
        SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> "Hiányzik a mikrofon engedély."
        SpeechRecognizer.ERROR_NETWORK -> "Hálózati hiba a beszédfelismerés közben."
        SpeechRecognizer.ERROR_NETWORK_TIMEOUT -> "Időtúllépés a beszédfelismerésnél."
        SpeechRecognizer.ERROR_NO_MATCH -> "Nem értettem, kérlek ismételd meg."
        SpeechRecognizer.ERROR_RECOGNIZER_BUSY -> "A beszédfelismerő jelenleg foglalt."
        SpeechRecognizer.ERROR_SERVER -> "Szerverhiba a beszédfelismerésnél."
        SpeechRecognizer.ERROR_SPEECH_TIMEOUT -> "Nem érkezett hangbemenet."
        else -> "Beszédfelismerési hiba (kód: $code)."
    }
}
