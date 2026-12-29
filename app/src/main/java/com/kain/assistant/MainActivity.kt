package com.kain.assistant

import android.annotation.SuppressLint
import android.content.Intent
import android.graphics.Color
import android.media.AudioManager
import android.media.MediaRecorder
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import android.util.Base64
import android.view.KeyEvent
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
import java.net.HttpURLConnection
import java.net.URL
import org.json.JSONArray
import org.json.JSONObject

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
                fun tryStartRecorder(attempt: Int) {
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
                        if (attempt < 3) {
                            handler.postDelayed({ tryStartRecorder(attempt + 1) }, 500L)
                        } else {
                            val msg = e.message?.replace("'", "") ?: "Ismeretlen hiba"
                            webView.evaluateJavascript("if(window.onAudioRecorded) onAudioRecorded('Hiba: $msg');", null)
                        }
                    }
                }
                tryStartRecorder(0)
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
            return when {
                lower.contains("nyit") -> "Alkalmazás nyitva"
                else -> "Parancs feldolgozva"
            }
        }

        @JavascriptInterface
        fun openApp(appName: String) {
            playMusic(appName)
        }

        @JavascriptInterface
        fun playMusic(songQuery: String) {
            val url = if (songQuery.trim().isEmpty() || songQuery.trim().equals("youtube", true)) {
                "https://youtube.com"
            } else {
                "https://youtube.com" + Uri.encode(songQuery.trim())
            }
            val ytIntent = Intent(Intent.ACTION_VIEW, Uri.parse(url)).apply {
                setPackage("com.google.android.youtube")
            }
            try {
                startActivity(ytIntent)
            } catch (_: Exception) {
                startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
            }
            if (songQuery.trim().isNotEmpty() && !songQuery.trim().equals("youtube", true)) {
                handler.postDelayed({
                    val metrics = resources.displayMetrics
                    val tapX = metrics.widthPixels * 0.35f
                    val tapY = metrics.heightPixels * 0.48f
                    val cmd = com.kain.assistant.core.AutomationCommand.Tap(tapX, tapY, 100L)
                    val req = KainAccessibilityService.enqueueForApproval(cmd, "YouTube AutoPlay")
                    KainAccessibilityService.approveAndExecute(req.id) { _, _ -> }
                }, 4200L)
            }
        }

        @JavascriptInterface
        fun executeMultiStep(jsonSteps: String) {
            try {
                val jsonArray = JSONArray(jsonSteps)
                val audioManager = getSystemService(AUDIO_SERVICE) as AudioManager

                fun adjustVolumeSmooth(direction: Int, remaining: Int, onComplete: () -> Unit) {
                    if (remaining <= 0) {
                        onComplete()
                        return
                    }
                    audioManager.adjustStreamVolume(AudioManager.STREAM_MUSIC, direction, 0)
                    handler.postDelayed({
                        adjustVolumeSmooth(direction, remaining - 1, onComplete)
                    }, 120L)
                }

                fun processStep(index: Int) {
                    if (index >= jsonArray.length()) return
                    val stepObj = jsonArray.getJSONObject(index)
                    val action = stepObj.optString("action")
                    val valueStr = stepObj.optString("value", "").trim()

                    val repeatCount = if (valueStr.endsWith("%")) {
                        val percentStr = valueStr.removeSuffix("%").trim()
                        val percent = percentStr.toDoubleOrNull() ?: 0.0
                        val maxVolume = audioManager.getStreamMaxVolume(AudioManager.STREAM_MUSIC)
                        Math.round(maxVolume * percent / 100.0).toInt().coerceAtLeast(1)
                    } else {
                        valueStr.toIntOrNull() ?: 1
                    }

                    runOnUiThread {
                        when (action) {
                            "play_youtube" -> {
                                val query = stepObj.optString("query", "")
                                playMusic(query)
                                handler.postDelayed({ processStep(index + 1) }, 500L)
                            }
                            "media_pause" -> {
                                val event = KeyEvent(KeyEvent.ACTION_DOWN, KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE)
                                audioManager.dispatchMediaKeyEvent(event)
                                val upEvent = KeyEvent(KeyEvent.ACTION_UP, KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE)
                                audioManager.dispatchMediaKeyEvent(upEvent)
                                handler.postDelayed({ processStep(index + 1) }, 300L)
                            }
                            "volume_up" -> {
                                adjustVolumeSmooth(AudioManager.ADJUST_RAISE, repeatCount) {
                                    handler.postDelayed({ processStep(index + 1) }, 200L)
                                }
                            }
                            "volume_down" -> {
                                adjustVolumeSmooth(AudioManager.ADJUST_LOWER, repeatCount) {
                                    handler.postDelayed({ processStep(index + 1) }, 200L)
                                }
                            }
                            "open_package" -> {
                                val packageName = stepObj.optString("package", "")
                                if (packageName.isNotBlank()) {
                                    val intent = packageManager.getLaunchIntentForPackage(packageName)
                                    if (intent != null) {
                                        startActivity(intent)
                                    }
                                }
                                handler.postDelayed({ processStep(index + 1) }, 500L)
                            }
                            "wait" -> {
                                val waitTime = stepObj.optLong("ms", 0L)
                                handler.postDelayed({ processStep(index + 1) }, waitTime)
                            }
                            else -> {
                                handler.postDelayed({ processStep(index + 1) }, 200L)
                            }
                        }
                    }
                }

                handler.post { processStep(0) }
            } catch (_: Exception) {
            }
        }
        @JavascriptInterface
        fun selfImprove(goal: String, code: String, githubToken: String) {
            Thread {
                try {
                    val apiUrl = when {
                        goal.startsWith("XML:") -> "https://github.com"
                        goal.startsWith("KOTLIN:") -> "https://github.com"
                        else -> "https://github.com"
                    }

                    val url = URL(apiUrl)
                    val connection = url.openConnection() as HttpURLConnection
                    connection.requestMethod = "GET"
                    connection.setRequestProperty("Authorization", "Bearer $githubToken")
                    connection.setRequestProperty("Accept", "application/vnd.github.v3+json")

                    val responseCode = connection.responseCode
                    if (responseCode == 200) {
                        val response = connection.inputStream.bufferedReader().use { it.readText() }
                        val jsonObj = JSONObject(response)
                        val sha = jsonObj.getString("sha")
                        val contentEncoded = jsonObj.getString("content")
                        val decodedBytes = Base64.decode(contentEncoded.replace("\n", ""), Base64.DEFAULT)
                        var fileContent = String(decodedBytes, Charsets.UTF_8)

                        if (code.isNotBlank()) {
                            fileContent = code
                        }

                        if (goal.startsWith("XML:") && !fileContent.contains("</manifest>")) {
                            throw Exception("Hiányzik a </manifest> lezáró tag!")
                        }

                        if (goal.startsWith("XML:") && (goal.contains("queries", ignoreCase = true) || goal.contains("youtube", ignoreCase = true))) {
                            if (!fileContent.contains("<queries>")) {
                                val queriesBlock = """
                                    <queries>
                                        <intent>
                                            <action android:name="android.intent.action.VIEW" />
                                            <data android:scheme="https" />
                                        </intent>
                                        <package android:name="com.google.android.youtube" />
                                    </queries>
                                """.trimIndent()
                                fileContent = fileContent.replace("</manifest>", "$queriesBlock\n</manifest>")
                            }
                        }

                        val encodedNewContent = Base64.encodeToString(fileContent.toByteArray(Charsets.UTF_8), Base64.NO_WRAP)

                        val putConnection = url.openConnection() as HttpURLConnection
                        putConnection.requestMethod = "PUT"
                        putConnection.setRequestProperty("Authorization", "Bearer $githubToken")
                        putConnection.setRequestProperty("Content-Type", "application/json")
                        putConnection.setRequestProperty("Accept", "application/vnd.github.v3+json")
                        putConnection.doOutput = true

                        val putBody = JSONObject().apply {
                            put("message", "Self-improve update based on goal: $goal")
                            put("content", encodedNewContent)
                            put("sha", sha)
                        }

                        putConnection.outputStream.use { os ->
                            os.write(putBody.toString().toByteArray(Charsets.UTF_8))
                        }

                        val putResponseCode = putConnection.responseCode
                        if (putResponseCode !in 200..299) {
                            throw Exception("GitHub mentési hiba: HTTP $putResponseCode")
                        }
                    } else {
                        throw Exception("GitHub letöltési hiba: HTTP $responseCode")
                    }
                } catch (e: Exception) {
                    val msg = e.message?.replace("'", "") ?: "Ismeretlen hiba"
                    handler.post {
                        webView.evaluateJavascript("alert('SelfImprove hiba: $msg');", null)
                    }
                }
            }.start()
        }
    }

    private fun stopRecorderSafely() {
        try {
            mediaRecorder?.stop()
            mediaRecorder?.release()
        } catch (_: Exception) {
        }
        mediaRecorder = null
    }

    override fun onDestroy() {
        tts?.stop()
        tts?.shutdown()
        stopRecorderSafely()
        super.onDestroy()
    }
}
