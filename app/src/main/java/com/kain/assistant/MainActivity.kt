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

    inner class AndroidAudioBridge {
        @JavascriptInterface
        fun log(message: String) {
            android.util.Log.d("AndroidAudio", message)
        }

        @JavascriptInterface
        fun startRecording() {
            if (isRecording) return
            try {
                audioFile = File(cacheDir, "audio_record.3gp")
                mediaRecorder = MediaRecorder().apply {
                    setAudioSource(MediaRecorder.AudioSource.MIC)
                    setOutputFormat(MediaRecorder.OutputFormat.THREE_GPP)
                    setAudioEncoder(MediaRecorder.AudioEncoder.AMR_NB)
                    setOutputFile(audioFile!!.absolutePath)
                    prepare()
                    start()
                }
                isRecording = true
                silenceStartTime = System.currentTimeMillis()
                hasSpoken = false

                val silenceRunnable = object : Runnable {
                    override fun run() {
                        if (!isRecording) return
                        val recorder = mediaRecorder
                        if (recorder != null) {
                            try {
                                val maxAmplitude = recorder.maxAmplitude
                                val currentTime = System.currentTimeMillis()
                                if (maxAmplitude > 1000) {
                                    hasSpoken = true
                                    silenceStartTime = currentTime
                                } else if (hasSpoken && (currentTime - silenceStartTime > 2500)) {
                                    stopRecording()
                                    return
                                }
                            } catch (e: Exception) {
                                e.printStackTrace()
                            }
                        }
                        handler.postDelayed(this, 200)
                    }
                }
                handler.postDelayed(silenceRunnable, 200)
            } catch (e: Exception) {
                e.printStackTrace()
                isRecording = false
            }
        }

        @JavascriptInterface
        fun stopRecording() {
            if (!isRecording) return
            try {
                mediaRecorder?.apply {
                    stop()
                    release()
                }
            } catch (e: Exception) {
                e.printStackTrace()
            }
            mediaRecorder = null
            isRecording = false

            audioFile?.let { file ->
                if (file.exists()) {
                    try {
                        val bytes = file.readBytes()
                        val base64 = Base64.encodeToString(bytes, Base64.NO_WRAP)
                        handler.post {
                            webView.evaluateJavascript("if (typeof onAudioRecorded === 'function') { onAudioRecorded('$base64'); }", null)
                        }
                    } catch (e: Exception) {
                        e.printStackTrace()
                    }
                }
            }
        }

        @JavascriptInterface
        fun speak(text: String) {
            if (ttsReady) {
                tts?.speak(text, TextToSpeech.QUEUE_FLUSH, null, "tts_utterance")
            }
        }

        @JavascriptInterface
        fun stopSpeaking() {
            tts?.stop()
        }

        @JavascriptInterface
        fun playMusic(songQuery: String) {
            val intent = Intent(Intent.ACTION_VIEW, Uri.parse("https://www.youtube.com/results?search_query=" + Uri.encode(songQuery)))
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            startActivity(intent)

            handler.postDelayed({
                if (KainAccessibilityService.instance != null) {
                    val metrics = resources.displayMetrics
                    val x = (metrics.widthPixels * 0.32f)
                    val y = (metrics.heightPixels * 0.72f)
                    KainAccessibilityService.instance?.clickAt(x, y)
                }
            }, 3200)
        }

        @JavascriptInterface
        fun executeMultiStep(jsonSteps: String) {
            try {
                val jsonArray = JSONArray(jsonSteps)
                for (i in 0 until jsonArray.length()) {
                    val action = jsonArray.getJSONObject(i)
                    val type = action.optString("type")
                    when (type) {
                        "play_youtube" -> {
                            val query = action.optString("query")
                            if (query.isNotEmpty()) {
                                playMusic(query)
                            }
                        }
                        "open_url" -> {
                            val url = action.optString("url")
                            if (url.isNotEmpty()) {
                                val intent = Intent(Intent.ACTION_VIEW, Uri.parse(url))
                                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                                startActivity(intent)
                            }
                        }
                        "media_pause" -> {
                            val audioManager = getSystemService(AUDIO_SERVICE) as AudioManager
                            val downEvent = KeyEvent(KeyEvent.ACTION_DOWN, KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE)
                            val upEvent = KeyEvent(KeyEvent.ACTION_UP, KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE)
                            audioManager.dispatchMediaKeyEvent(downEvent)
                            audioManager.dispatchMediaKeyEvent(upEvent)
                        }
                        "volume_up" -> {
                            val audioManager = getSystemService(AUDIO_SERVICE) as AudioManager
                            val percent = action.optInt("percent", 10)
                            val max = audioManager.getStreamMaxVolume(AudioManager.STREAM_MUSIC)
                            val current = audioManager.getStreamVolume(AudioManager.STREAM_MUSIC)
                            val target = kotlin.math.min(max, current + kotlin.math.max(1, (max * percent / 100)))
                            audioManager.setStreamVolume(AudioManager.STREAM_MUSIC, target, 0)
                        }
                        "volume_down" -> {
                            val audioManager = getSystemService(AUDIO_SERVICE) as AudioManager
                            val percent = action.optInt("percent", 10)
                            val max = audioManager.getStreamMaxVolume(AudioManager.STREAM_MUSIC)
                            val current = audioManager.getStreamVolume(AudioManager.STREAM_MUSIC)
                            val target = kotlin.math.max(0, current - kotlin.math.max(1, (max * percent / 100)))
                            audioManager.setStreamVolume(AudioManager.STREAM_MUSIC, target, 0)
                        }
                        "open_package" -> {
                            val packageName = action.optString("package")
                            if (packageName.isNotEmpty()) {
                                val launchIntent = packageManager.getLaunchIntentForPackage(packageName)
                                if (launchIntent != null) {
                                    startActivity(launchIntent)
                                }
                            }
                        }
                        "wait" -> {
                            val duration = action.optLong("duration", 1000L)
                            try {
                                Thread.sleep(duration)
                            } catch (e: InterruptedException) {
                                e.printStackTrace()
                            }
                        }
                    }
                }
            } catch (e: Exception) {
                e.printStackTrace()
            }
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.dark(Color.TRANSPARENT),
            navigationBarStyle = SystemBarStyle.dark(Color.TRANSPARENT)
        )
        
        webView = WebView(this)
        setContentView(webView)

        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            allowFileAccess = true
            allowContentAccess = true
            mediaPlaybackRequiresUserGesture = false
        }

        webView.webChromeClient = object : WebChromeClient() {
            override fun onPermissionRequest(request: PermissionRequest?) {
                request?.grant(request.resources)
            }
        }

        webView.webViewClient = WebViewClient()
        webView.addJavascriptInterface(KainWebBridge(applicationContext) { _, _ -> }, "KainAndroidBridge")
        webView.addJavascriptInterface(AndroidAudioBridge(), "AndroidAudio")
        webView.addJavascriptInterface(KainWebBridge(this), "AndroidBridge")
        webView.loadUrl("file:///android_asset/index.html")

        tts = TextToSpeech(this, this)
    }

    override fun onInit(status: Int) {
        if (status == TextToSpeech.SUCCESS) {
            val result = tts?.setLanguage(Locale("hu", "HU"))
            if (result == TextToSpeech.LANG_MISSING_DATA || result == TextToSpeech.LANG_NOT_SUPPORTED) {
                tts?.language = Locale.US
            }
            ttsReady = true
            tts?.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
                override fun onStart(utteranceId: String?) {}
                override fun onDone(utteranceId: String?) {}
                @Deprecated("Deprecated in Java")
                override fun onError(utteranceId: String?) {}
            })
        }
    }

    fun executeMultiStep(actions: JSONArray) {
        for (i in 0 until actions.length()) {
            val action = actions.getJSONObject(i)
            val type = action.optString("type")
            when (type) {
                "open_url" -> {
                    val url = action.optString("url")
                    if (url.isNotEmpty()) {
                        val intent = Intent(Intent.ACTION_VIEW, Uri.parse(url))
                        startActivity(intent)
                    }
                }
            }
        }
    }

    override fun onDestroy() {
        tts?.stop()
        tts?.shutdown()
        mediaRecorder?.release()
        super.onDestroy()
    }
}