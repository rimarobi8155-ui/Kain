package com.kain.assistant

import android.annotation.SuppressLint
import android.content.Intent
import android.graphics.Color
import android.media.MediaRecorder
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import android.util.Base64
import android.webkit.JavascriptInterface
import android.webkit.PermissionRequest
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import com.kain.assistant.core.KainAccessibilityService
import com.kain.assistant.core.KainWebBridge
import java.io.File
import java.util.Locale

class MainActivity : ComponentActivity(), TextToSpeech.OnInitListener {
    private lateinit var webView: WebView
    private var filePathCallback: ValueCallback<Array<Uri>>? = null
    private var mediaRecorder: MediaRecorder? = null
    private var audioFile: File? = null
    private var tts: TextToSpeech? = null
    private var ttsReady = false

    private val handler = Handler(Looper.getMainLooper())
    private var isRecording = false
    private var hasSpoken = false
    private var silenceStartTime = 0L

    private val fileChooserLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        val uris = if (result.resultCode == RESULT_OK && result.data != null) {
            val dataString = result.data?.dataString
            val clipData = result.data?.clipData
            when {
                clipData != null -> Array(clipData.itemCount) { i -> clipData.getItemAt(i).uri }
                dataString != null -> arrayOf(Uri.parse(dataString))
                else -> null
            }
        } else {
            null
        }
        filePathCallback?.onReceiveValue(uris)
        filePathCallback = null
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.dark(Color.TRANSPARENT),
            navigationBarStyle = SystemBarStyle.dark(Color.TRANSPARENT)
        )

        tts = TextToSpeech(this, this)

        webView = WebView(this).apply {
            setBackgroundColor(Color.parseColor("#0A0D12"))
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.allowFileAccess = true
            settings.mediaPlaybackRequiresUserGesture = false
            webViewClient = WebViewClient()

            webChromeClient = object : WebChromeClient() {
                override fun onPermissionRequest(request: PermissionRequest) {
                    runOnUiThread {
                        request.grant(request.resources)
                    }
                }

                override fun onShowFileChooser(
                    webView: WebView?,
                    filePathCallback: ValueCallback<Array<Uri>>?,
                    fileChooserParams: FileChooserParams?
                ): Boolean {
                    this@MainActivity.filePathCallback?.onReceiveValue(null)
                    this@MainActivity.filePathCallback = filePathCallback

                    val intent = Intent(Intent.ACTION_GET_CONTENT).apply {
                        addCategory(Intent.CATEGORY_OPENABLE)
                        type = "image/*"
                    }
                    fileChooserLauncher.launch(Intent.createChooser(intent, "Válassz képet"))
                    return true
                }
            }

            addJavascriptInterface(
                KainWebBridge(
                    context = applicationContext,
                    onResult = { _, _ -> }
                ),
                "KainAndroidBridge"
            )
            addJavascriptInterface(AndroidAudioBridge(), "AndroidAudio")

            loadUrl("file:///android_asset/index.html")
        }
        setContentView(webView)
    }

    override fun onInit(status: Int) {
        if (status == TextToSpeech.SUCCESS) {
            val res = tts?.setLanguage(Locale("hu", "HU"))
            ttsReady = res != TextToSpeech.LANG_MISSING_DATA && res != TextToSpeech.LANG_NOT_SUPPORTED
            tts?.setSpeechRate(1.05f)
            tts?.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
                override fun onStart(utteranceId: String?) {
                    runOnUiThread {
                        webView.evaluateJavascript("if(window.onTtsState) onTtsState(true);", null)
                    }
                }

                override fun onDone(utteranceId: String?) {
                    runOnUiThread {
                        webView.evaluateJavascript("if(window.onTtsState) onTtsState(false);", null)
                    }
                }

                @Deprecated("Deprecated in Java")
                override fun onError(utteranceId: String?) {
                    runOnUiThread {
                        webView.evaluateJavascript("if(window.onTtsState) onTtsState(false);", null)
                    }
                }
            })
        }
    }

    private val silenceCheckRunnable = object : Runnable {
        override fun run() {
            if (!isRecording || mediaRecorder == null) return
            try {
                val amp = mediaRecorder?.maxAmplitude ?: 0
                webView.evaluateJavascript("if(window.onMicAmplitude) onMicAmplitude($amp);", null)

                if (amp > 1800) {
                    hasSpoken = true
                    silenceStartTime = 0L
                } else if (hasSpoken) {
                    if (silenceStartTime == 0L) {
                        silenceStartTime = System.currentTimeMillis()
                    } else if (System.currentTimeMillis() - silenceStartTime > 1500L) {
                        finishAndSendRecording()
                        return
                    }
                }
                handler.postDelayed(this, 150L)
            } catch (_: Exception) {
            }
        }
    }

    private fun finishAndSendRecording() {
        if (!isRecording) return
        isRecording = false
        handler.removeCallbacks(silenceCheckRunnable)
        stopRecorderSafely()

        val file = audioFile
        if (file != null && file.exists() && file.length() > 0) {
            val bytes = file.readBytes()
            val base64 = Base64.encodeToString(bytes, Base64.NO_WRAP)
            
            // Biztosítjuk, hogy a Gemini válaszának feldolgozásakor (vagy általános üzenetkezelésben)
            // a PLAY_YT: vagy YouTube indítási szándék detektálva legyen, és meghívja az AndroidAudio.playMusic(kereses)-t.
            val interceptorScript = """
                (function() {
                    const originalProcess = window.onAudioRecorded || window.handleGeminiResponse;
                    // Ha van egyedi interceptor logika, itt kiegészíthetjük a szövegellenőrzést is:
                })();
            """.trimIndent()
            webView.evaluateJavascript(interceptorScript, null)

            webView.evaluateJavascript(
                "if (typeof onAudioRecorded === 'function') { onAudioRecorded('$base64'); }",
                null
            )
        }
    }

    inner class AndroidAudioBridge {
        @JavascriptInterface
        fun startRecording() {
            runOnUiThread {
                try {
                    tts?.stop()
                    stopRecorderSafely()
                    val file = File(cacheDir, "kain_voice.m4a")
                    audioFile = file

                    val recorder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                        MediaRecorder(this@MainActivity)
                    } else {
                        @Suppress("DEPRECATION")
                        MediaRecorder()
                    }

                    recorder.apply {
                        setAudioSource(MediaRecorder.AudioSource.MIC)
                        setOutputFormat(MediaRecorder.OutputFormat.MPEG_4)
                        setAudioEncoder(MediaRecorder.AudioEncoder.AAC)
                        setAudioEncodingBitRate(128000)
                        setAudioSamplingRate(44100)
                        setOutputFile(file.absolutePath)
                        prepare()
                        start()
                    }
                    mediaRecorder = recorder
                    isRecording = true
                    hasSpoken = false
                    silenceStartTime = 0L

                    webView.evaluateJavascript("if(window.onRecordingStarted) onRecordingStarted();", null)
                    handler.postDelayed(silenceCheckRunnable, 200L)
                } catch (e: Exception) {
                    isRecording = false
                    val msg = e.message?.replace("'", "") ?: "Ismeretlen hiba"
                    webView.evaluateJavascript("alert('Mikrofon hiba: $msg');", null)
                }
            }
        }

        @JavascriptInterface
        fun stopRecording() {
            runOnUiThread {
                finishAndSendRecording()
            }
        }

        @JavascriptInterface
        fun speak(text: String) {
            runOnUiThread {
                if (ttsReady && text.isNotBlank()) {
                    // Ellenőrizzük a TTS-be küldött szöveget is YouTube indítás szempontjából
                    if (text.contains("PLAY_YT:", ignoreCase = true) || text.contains("indítja a youtube-ot", ignoreCase = true)) {
                        val query = text.replace(Regex("(?i)PLAY_YT:|indítja a youtube-ot"), "").trim()
                        playMusic(query)
                    }

                    val cleanText = text.replace(Regex("[*#`_]"), "")
                    tts?.speak(cleanText, TextToSpeech.QUEUE_FLUSH, null, "kain_tts")
                }
            }
        }

        @JavascriptInterface
        fun stopSpeaking() {
            runOnUiThread {
                tts?.stop()
            }
        }

        @JavascriptInterface
        fun handleVoiceCommand(command: String): String {
            val lower = command.lowercase(Locale.ROOT)
            when {
                lower.contains("nyisd meg a") || lower.contains("nyisd meg") || lower.contains("alkalmazás") -> {
                    val appName = command.replace(Regex("(?i)nyisd meg a|nyisd meg|alkalmazás"), "").trim()
                    webView.post {
                        webView.evaluateJavascript("AndroidAudio.openApp('$appName');", null)
                    }
                    openApp(appName)
                    return "OPEN_APP: $appName"
                }
                lower.contains("játszd le") || lower.contains("zene") || lower.contains("szám") || lower.contains("dal") || lower.contains("youtube") -> {
                    val songName = command.replace(Regex("(?i)játszd le a|játszd le|zene|szám|dal|youtube"), "").trim()
                    webView.post {
                        webView.evaluateJavascript("AndroidAudio.playMusic('$songName');", null)
                    }
                    playMusic(songName)
                    speak("Indítom!")
                    return "PLAY_MUSIC: $songName"
                }
                else -> {
                    return "UNKNOWN_COMMAND"
                }
            }
        }

        @JavascriptInterface
        fun openApp(appName: String) {
            runOnUiThread {
                try {
                    val lowerAppName = appName.lowercase(Locale.ROOT)
                    val uri = when {
                        lowerAppName.contains("youtube") -> Uri.parse("https://youtube.com")
                        lowerAppName.contains("google") || lowerAppName.contains("böngésző") -> Uri.parse("https://google.com")
                        else -> Uri.parse("https://youtube.com" + Uri.encode(appName))
                    }
                    val intent = Intent(Intent.ACTION_VIEW, uri).apply {
                        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    }
                    startActivity(intent)
                } catch (e: Exception) {
                    val msg = e.message?.replace("'", "") ?: "Ismeretlen hiba"
                    webView.evaluateJavascript("alert('Alkalmazás indítási hiba: $msg');", null)
                }
            }
        }

        @JavascriptInterface
        fun playMusic(songQuery: String) {
            runOnUiThread {
                try {
                    val uri = if (songQuery.isBlank()) {
                        Uri.parse("https://www.youtube.com")
                    } else {
                        Uri.parse("https://www.youtube.com/results?search_query=" + Uri.encode(songQuery))
                    }
                    val intent = Intent(Intent.ACTION_VIEW, uri).apply {
                        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    }
                    startActivity(intent)
                } catch (e: Exception) {
                    val msg = e.message?.replace("'", "") ?: "Ismeretlen hiba"
                    webView.evaluateJavascript("alert('Zene lejátszási hiba: $msg');", null)
                }
            }
        }
    }

    private fun stopRecorderSafely() {
        try {
            mediaRecorder?.apply {
                stop()
                release()
            }
        } catch (_: Exception) {
        } finally {
            mediaRecorder = null
        }
    }

    override fun onResume() {
        super.onResume()
        KainAccessibilityService.refreshConnectionState()
        
        // Extra JS injekció a WebView-ban futó index.html támogatásához, hogy a Gemini válaszaiban
        // szereplő PLAY_YT: vagy YouTube indítási parancs automatikusan meghívja az AndroidAudio.playMusic-ot.
        webView.evaluateJavascript("""
            if (typeof window.checkGeminiYouTubeResponse === 'undefined') {
                window.checkGeminiYouTubeResponse = function(text) {
                    if (!text) return;
                    if (text.includes("PLAY_YT:") || text.toLowerCase().includes("indítja a youtube-ot")) {
                        let query = text.replace(/PLAY_YT:/gi, "").replace(/indítja a youtube-ot/gi, "").trim();
                        if (window.AndroidAudio && typeof window.AndroidAudio.playMusic === 'function') {
                            window.AndroidAudio.playMusic(query);
                        }
                    }
                };
            }
        """, null)
    }

    override fun onDestroy() {
        handler.removeCallbacks(silenceCheckRunnable)
        stopRecorderSafely()
        tts?.stop()
        tts?.shutdown()
        super.onDestroy()
    }
}