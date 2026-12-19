package com.kain.assistant.voice

import android.content.Context
import android.os.Bundle
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import java.util.Locale
import java.util.UUID

class KainTtsManager(
    context: Context,
    private val onSpeakingStarted: () -> Unit,
    private val onSpeakingFinished: () -> Unit
) {
    private var tts: TextToSpeech? = null
    private var isReady = false

    init {
        tts = TextToSpeech(context.applicationContext) { status ->
            if (status == TextToSpeech.SUCCESS) {
                val huLocale = Locale("hu", "HU")
                val result = tts?.setLanguage(huLocale)
                if (result == TextToSpeech.LANG_MISSING_DATA || result == TextToSpeech.LANG_NOT_SUPPORTED) {
                    tts?.setLanguage(Locale.getDefault())
                }
                tts?.setSpeechRate(1.02f)
                tts?.setPitch(0.95f)
                isReady = true
            }
        }

        tts?.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
            override fun onStart(utteranceId: String?) {
                onSpeakingStarted()
            }

            override fun onDone(utteranceId: String?) {
                onSpeakingFinished()
            }

            @Deprecated("Deprecated in Java")
            override fun onError(utteranceId: String?) {
                onSpeakingFinished()
            }

            override fun onError(utteranceId: String?, errorCode: Int) {
                onSpeakingFinished()
            }
        })
    }

    fun speak(text: String) {
        val clean = text.trim()
        if (!isReady || clean.isEmpty()) {
            onSpeakingFinished()
            return
        }

        val utteranceId = UUID.randomUUID().toString()
        val params = Bundle()
        tts?.speak(clean, TextToSpeech.QUEUE_FLUSH, params, utteranceId)
    }

    fun stop() {
        try {
            tts?.stop()
        } catch (_: Exception) {
        }
        onSpeakingFinished()
    }

    fun shutdown() {
        try {
            tts?.stop()
            tts?.shutdown()
        } catch (_: Exception) {
        }
        tts = null
        isReady = false
    }
}
