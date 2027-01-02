package com.kain.assistant

import android.Manifest
import android.annotation.SuppressLint
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.media.AudioFormat
import android.media.AudioManager
import android.media.AudioRecord
import android.media.MediaRecorder
import android.media.audiofx.AcousticEchoCanceler
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import android.util.Base64
import android.view.KeyEvent
import android.view.View
import android.view.ViewGroup
import android.webkit.JavascriptInterface
import android.webkit.PermissionRequest
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebView
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebViewClient
import java.io.ByteArrayInputStream
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.ContextCompat
import com.kain.assistant.core.AutomationCommand
import com.kain.assistant.core.GlobalBridgeAction
import com.kain.assistant.core.KainAccessibilityService
import com.kain.assistant.core.KainWakeService
import com.kain.assistant.core.KainWebBridge
import org.json.JSONArray
import java.io.ByteArrayOutputStream
import java.io.File
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.util.ArrayDeque
import java.util.Locale
import java.util.concurrent.atomic.AtomicBoolean
import kotlin.math.max
import kotlin.math.roundToInt
import kotlin.math.sqrt

class MainActivity : ComponentActivity(), TextToSpeech.OnInitListener {
    private companion object {
        const val SPEECH_AMP_THRESHOLD = 1450
        const val PCM_SAMPLE_RATE = 16000
        const val PCM_FRAME_SAMPLES = 1024 // ~64 ms per frame at 16 kHz
        const val PCM_PRE_ROLL_FRAMES = 5  // ~320 ms pre-roll so first syllable is never clipped
        const val PCM_BASE_SPEECH_RMS = 620f
        const val PCM_HPF_ALPHA = 0.958f   // ~110 Hz side-chain high-pass (VAD only, never alters voice)
        const val MIN_SPEECH_HITS = 3
        const val POLL_MS = 100L
        const val SILENCE_CUT_MS = 850L
        const val IDLE_RESTART_MS = 6000L
        const val MAX_RECORD_MS = 12000L
        const val JARVIS_RESUME_DELAY_MS = 1100L
        const val JARVIS_AFTER_SEND_MS = 5200L
        const val YOUTUBE_PKG = "com.google.android.youtube"
        const val YT_PROXY_HOST = "kain-assistant.app"
        val YT_ID_REGEX = Regex("^[A-Za-z0-9_-]{6,20}$")
    }

    private lateinit var webView: WebView
    private var filePathCallback: ValueCallback<Array<Uri>>? = null
    private var customView: View? = null
    private var customViewCallback: WebChromeClient.CustomViewCallback? = null
    private var mediaRecorder: MediaRecorder? = null
    private var audioFile: File? = null
    private var audioRecord: AudioRecord? = null
    private var captureThread: Thread? = null
    private var echoCanceler: AcousticEchoCanceler? = null
    private val pcmCaptureActive = AtomicBoolean(false)
    private val pcmForceSend = AtomicBoolean(false)
    private var tts: TextToSpeech? = null
    private var ttsReady = false
    private var ttsSpeaking = false

    private val handler = Handler(Looper.getMainLooper())
    private var isRecording = false
    private var hasSpoken = false
    private var speechHits = 0
    private var recordingStartTime = 0L
    private var silenceStartTime = 0L
    private var jarvisMode = false
    @Volatile private var duckActive = false
    @Volatile private var duckPrevVol = -1
    @Volatile private var activeProfile = "internal"
    @Volatile private var cfgBaseSpeechRms = PCM_BASE_SPEECH_RMS
    @Volatile private var cfgNoiseMult = 2.65f
    @Volatile private var cfgMinSpeechHits = MIN_SPEECH_HITS
    @Volatile private var cfgSilenceCutMs = SILENCE_CUT_MS
    @Volatile private var cfgDuckTargetStep = -1
    @Volatile private var cfgBtSettleMs = 280L
    @Volatile private var calibActive = false
    private var activityVisible = false
    private var activityDestroyed = false
    private var pendingRecordAfterPermission = false
    private var pendingJarvisAfterPermission = false

    private val audioPermissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { granted ->
        val wantRecord = pendingRecordAfterPermission
        val wantJarvis = pendingJarvisAfterPermission
        pendingRecordAfterPermission = false
        pendingJarvisAfterPermission = false
        if (granted) {
            if (wantJarvis) {
                startWakeServiceIfAllowed()
                scheduleJarvisListen(450L)
            } else if (wantRecord) {
                startRecordingInternal()
            }
        } else {
            notifyJs("if(window.onAudioRecorded) window.onAudioRecorded('Hiba: Nincs mikrofon engedély.');")
        }
    }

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

        KainWakeService.onStopRequested = {
            runOnUiThread {
                jarvisMode = false
                handler.removeCallbacks(jarvisRestartRunnable)
                handler.removeCallbacks(silenceCheckRunnable)
                if (isRecording) {
                    isRecording = false
                    stopRecorderSafely()
                }
                notifyJs("if(window.KainVoiceIO) window.KainVoiceIO.setJarvis(false);")
            }
        }

        tts = TextToSpeech(this, this)

        webView = WebView(this).apply {
            setBackgroundColor(Color.parseColor("#0A0D12"))
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.allowFileAccess = true
            settings.mediaPlaybackRequiresUserGesture = false
            webViewClient = object : WebViewClient() {
                override fun shouldInterceptRequest(
                    view: WebView?,
                    request: WebResourceRequest?
                ): WebResourceResponse? {
                    val uri = request?.url ?: return super.shouldInterceptRequest(view, request)
                    if (uri.scheme == "https" && uri.host == YT_PROXY_HOST && uri.path == "/yt-embed") {
                        val videoId = uri.getQueryParameter("v") ?: ""
                        if (!YT_ID_REGEX.matches(videoId)) {
                            return WebResourceResponse("text/plain", "UTF-8", 400, "Bad Request", emptyMap(), ByteArrayInputStream(ByteArray(0)))
                        }
                        val embedUrl = "https://www.youtube.com/embed/$videoId?autoplay=1&enablejsapi=1&rel=0&playsinline=1&fs=0&origin=https%3A%2F%2F$YT_PROXY_HOST"
                        val html = buildString {
                            append("<!DOCTYPE html><html lang='hu'><head><meta charset='UTF-8'>")
                            append("<meta name='referrer' content='strict-origin-when-cross-origin'>")
                            append("<meta name='viewport' content='width=device-width,initial-scale=1'>")
                            append("<style>html,body,iframe{margin:0;padding:0;width:100%;height:100%;border:0;background:#0A0D12;overflow:hidden;}</style></head><body>")
                            append("<iframe id='yt' src='$embedUrl' allow='autoplay; encrypted-media; picture-in-picture' referrerpolicy='strict-origin-when-cross-origin'></iframe>")
                            append("<script>window.addEventListener('message',function(e){var f=document.getElementById('yt');if(!f||!f.contentWindow)return;try{var d=typeof e.data==='string'?JSON.parse(e.data):e.data;if(d&&d.event==='command'){f.contentWindow.postMessage(JSON.stringify(d),'https://www.youtube.com');}}catch(err){}});</script>")
                            append("</body></html>")
                        }
                        val headers = mapOf(
                            "Referrer-Policy" to "strict-origin-when-cross-origin",
                            "X-Content-Type-Options" to "nosniff",
                            "Cache-Control" to "no-store"
                        )
                        return WebResourceResponse(
                            "text/html",
                            "UTF-8",
                            200,
                            "OK",
                            headers,
                            ByteArrayInputStream(html.toByteArray(Charsets.UTF_8))
                        )
                    }
                    return super.shouldInterceptRequest(view, request)
                }

                override fun shouldOverrideUrlLoading(
                    view: WebView?,
                    request: WebResourceRequest?
                ): Boolean {
                    val uri = request?.url ?: return false
                    if (request.isForMainFrame && uri.scheme != "file" && uri.host != YT_PROXY_HOST) {
                        notifyJs("if(window.onMicLoopEvent) window.onMicLoopEvent('main_nav_blocked', '" + (uri.host ?: "unknown") + "');")
                        return true
                    }
                    return false
                }
            }

            webChromeClient = object : WebChromeClient() {
                override fun onPermissionRequest(request: PermissionRequest) {
                    runOnUiThread {
                        request.grant(request.resources)
                    }
                }

                override fun onShowCustomView(view: View?, callback: CustomViewCallback?) {
                    // Prevent embedded iframe fullscreen from trapping the user without KAIN controls.
                    notifyJs("if(window.onMicLoopEvent) window.onMicLoopEvent('iframe_fs_blocked', 'custom_view');")
                    if (customView != null) {
                        callback?.onCustomViewHidden()
                        return
                    }
                    customView = view
                    customViewCallback = callback
                    try {
                        callback?.onCustomViewHidden()
                    } catch (_: Exception) {
                    }
                    customView = null
                    customViewCallback = null
                }

                override fun onHideCustomView() {
                    val parent = customView?.parent as? ViewGroup
                    parent?.removeView(customView)
                    customView = null
                    customViewCallback = null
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

    override fun onResume() {
        super.onResume()
        activityVisible = true
        if (jarvisMode && !isRecording && !ttsSpeaking) {
            startWakeServiceIfAllowed()
            scheduleJarvisListen(JARVIS_RESUME_DELAY_MS)
        }
    }

    override fun onPause() {
        activityVisible = false
        if (jarvisMode && !KainWakeService.isRunning) {
            restoreMusicInternal("pause")
            notifyJs("if(window.onMicLoopEvent) window.onMicLoopEvent('mic_loop_pause_stop', 'wake_not_running');")
            handler.removeCallbacks(jarvisRestartRunnable)
            handler.removeCallbacks(silenceCheckRunnable)
            if (isRecording) {
                isRecording = false
                stopRecorderSafely()
            }
        } else if (!jarvisMode) {
            restoreMusicInternal("pause_idle")
            handler.removeCallbacks(jarvisRestartRunnable)
            handler.removeCallbacks(silenceCheckRunnable)
            if (isRecording) {
                isRecording = false
                stopRecorderSafely()
            }
        }
        super.onPause()
    }

    override fun onInit(status: Int) {
        if (status == TextToSpeech.SUCCESS) {
            val res = tts?.setLanguage(Locale("hu", "HU"))
            ttsReady = res != TextToSpeech.LANG_MISSING_DATA && res != TextToSpeech.LANG_NOT_SUPPORTED
            tts?.setSpeechRate(1.05f)
            tts?.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
                override fun onStart(utteranceId: String?) {
                    ttsSpeaking = true
                    handler.removeCallbacks(jarvisRestartRunnable)
                    notifyJs("if(window.onTtsState) window.onTtsState(true);")
                }

                override fun onDone(utteranceId: String?) {
                    ttsSpeaking = false
                    notifyJs("if(window.onTtsState) window.onTtsState(false);")
                    if (canContinueJarvis() && !isRecording) {
                        scheduleJarvisListen(JARVIS_RESUME_DELAY_MS)
                    }
                }

                @Deprecated("Deprecated in Java")
                override fun onError(utteranceId: String?) {
                    ttsSpeaking = false
                    notifyJs("if(window.onTtsState) window.onTtsState(false);")
                    if (canContinueJarvis() && !isRecording) {
                        scheduleJarvisListen(JARVIS_RESUME_DELAY_MS)
                    }
                }
            })
        }
    }

    private fun canContinueJarvis(): Boolean {
        return jarvisMode && !activityDestroyed && (activityVisible || KainWakeService.isRunning)
    }

    private fun startWakeServiceIfAllowed() {
        if (!hasRecordPermission() || KainWakeService.isRunning) return
        try {
            val intent = Intent(this, KainWakeService::class.java)
            ContextCompat.startForegroundService(this, intent)
        } catch (e: Exception) {
            val msg = (e.message ?: "start_err").replace("'", "").replace("\n", " ")
            notifyJs("if(window.onMicLoopEvent) window.onMicLoopEvent('wake_svc_err', '$msg');")
        }
    }

    private fun stopWakeService() {
        try {
            stopService(Intent(this, KainWakeService::class.java))
        } catch (_: Exception) {
        }
    }

    private val jarvisRestartRunnable = Runnable {
        if (canContinueJarvis() && !isRecording && !ttsSpeaking) {
            startRecordingInternal()
        } else if (jarvisMode && !activityDestroyed) {
            val reason = "vis=$activityVisible,wake=${KainWakeService.isRunning},rec=$isRecording,tts=$ttsSpeaking"
            notifyJs("if(window.onMicLoopEvent) window.onMicLoopEvent('mic_loop_skip', '$reason');")
        }
    }

    private fun scheduleJarvisListen(delayMs: Long) {
        handler.removeCallbacks(jarvisRestartRunnable)
        if (canContinueJarvis()) {
            handler.postDelayed(jarvisRestartRunnable, delayMs)
        } else if (jarvisMode && !activityDestroyed) {
            val reason = "vis=$activityVisible,wake=${KainWakeService.isRunning}"
            notifyJs("if(window.onMicLoopEvent) window.onMicLoopEvent('mic_sched_skip', '$reason');")
        }
    }

    private fun hasRecordPermission(): Boolean {
        return ContextCompat.checkSelfPermission(
            this,
            Manifest.permission.RECORD_AUDIO
        ) == PackageManager.PERMISSION_GRANTED
    }

    private fun notifyJs(script: String) {
        if (activityDestroyed) return
        runOnUiThread {
            if (!activityDestroyed && ::webView.isInitialized) {
                webView.evaluateJavascript(script, null)
            }
        }
    }

    private val silenceCheckRunnable = object : Runnable {
        override fun run() {
            if (!isRecording || mediaRecorder == null) return
            try {
                val now = System.currentTimeMillis()
                val elapsed = now - recordingStartTime
                val amp = mediaRecorder?.maxAmplitude ?: 0
                notifyJs("if(window.onMicAmplitude) window.onMicAmplitude($amp);")

                if (amp > SPEECH_AMP_THRESHOLD) {
                    speechHits++
                    if (speechHits >= MIN_SPEECH_HITS) {
                        hasSpoken = true
                        silenceStartTime = 0L
                    }
                } else {
                    if (!hasSpoken) speechHits = 0
                    if (hasSpoken) {
                        if (silenceStartTime == 0L) {
                            silenceStartTime = now
                        } else if (now - silenceStartTime >= SILENCE_CUT_MS) {
                            finishAndSendRecording(forceSend = false)
                            return
                        }
                    }
                }

                if (elapsed >= MAX_RECORD_MS) {
                    finishAndSendRecording(forceSend = false)
                    return
                }

                if (jarvisMode && !hasSpoken && elapsed >= IDLE_RESTART_MS) {
                    isRecording = false
                    handler.removeCallbacks(this)
                    stopRecorderSafely()
                    scheduleJarvisListen(350L)
                    return
                }

                handler.postDelayed(this, POLL_MS)
            } catch (e: Exception) {
                val msg = (e.message ?: "poll_err").replace("'", "").replace("\n", " ")
                notifyJs("if(window.onMicLoopEvent) window.onMicLoopEvent('mic_poll_err', '$msg');")
                isRecording = false
                stopRecorderSafely()
                if (canContinueJarvis()) scheduleJarvisListen(1000L)
            }
        }
    }

    private fun createConfiguredRecorder(file: File, source: Int): MediaRecorder {
        val recorder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            MediaRecorder(this@MainActivity)
        } else {
            @Suppress("DEPRECATION")
            MediaRecorder()
        }
        recorder.apply {
            setAudioSource(source)
            setOutputFormat(MediaRecorder.OutputFormat.MPEG_4)
            setAudioEncoder(MediaRecorder.AudioEncoder.AAC)
            setAudioEncodingBitRate(128000)
            setAudioSamplingRate(44100)
            setOutputFile(file.absolutePath)
            prepare()
            start()
        }
        return recorder
    }

    private fun startRecordingInternal() {
        runOnUiThread {
            if (activityDestroyed || isRecording) return@runOnUiThread
            if (!hasRecordPermission()) {
                pendingRecordAfterPermission = true
                audioPermissionLauncher.launch(Manifest.permission.RECORD_AUDIO)
                return@runOnUiThread
            }
            handler.removeCallbacks(jarvisRestartRunnable)

            fun tryStart(attempt: Int) {
                try {
                    if (ttsSpeaking) {
                        tts?.stop()
                        ttsSpeaking = false
                    }
                    stopRecorderSafely()
                    val file = File(cacheDir, "kain_voice.m4a")
                    if (file.exists()) file.delete()
                    audioFile = file

                    // Prefer zero-latency AudioRecord 16 kHz mono PCM with hardware AEC + moderate NS + AGC
                    if (tryStartPcmCapture()) {
                        return@tryStart
                    }

                    val recorder = try {
                        createConfiguredRecorder(file, MediaRecorder.AudioSource.VOICE_RECOGNITION)
                    } catch (_: Exception) {
                        createConfiguredRecorder(file, MediaRecorder.AudioSource.MIC)
                    }

                    mediaRecorder = recorder
                    isRecording = true
                    hasSpoken = false
                    speechHits = 0
                    recordingStartTime = System.currentTimeMillis()
                    silenceStartTime = 0L

                    notifyJs("if(window.onRecordingStarted) window.onRecordingStarted();")
                    handler.postDelayed(silenceCheckRunnable, 120L)
                } catch (e: Exception) {
                    isRecording = false
                    stopRecorderSafely()
                    if (attempt < 2) {
                        handler.postDelayed({ tryStart(attempt + 1) }, 350L)
                    } else {
                        val msg = (e.message ?: "Ismeretlen hiba").replace("'", "").replace("\n", " ")
                        notifyJs("if(window.onAudioRecorded) window.onAudioRecorded('Hiba: $msg');")
                    }
                }
            }

            tryStart(0)
        }
    }

    private fun finishAndSendRecording(forceSend: Boolean) {
        if (!isRecording) return
        if (pcmCaptureActive.get()) {
            pcmForceSend.set(forceSend)
            pcmCaptureActive.set(false)
            return
        }
        val shouldSend = forceSend || hasSpoken
        isRecording = false
        handler.removeCallbacks(silenceCheckRunnable)
        stopRecorderSafely()

        val file = audioFile
        if (shouldSend && file != null && file.exists() && file.length() > 1400L) {
            val bytes = file.readBytes()
            val base64 = Base64.encodeToString(bytes, Base64.NO_WRAP)
            notifyJs("if (typeof window.onAudioRecorded === 'function') { window.onAudioRecorded('$base64'); }")
            if (canContinueJarvis()) {
                scheduleJarvisListen(JARVIS_AFTER_SEND_MS)
            }
        } else {
            notifyJs("if (typeof window.onAudioRecorded === 'function') { window.onAudioRecorded(''); }")
            if (canContinueJarvis() && !ttsSpeaking) {
                scheduleJarvisListen(JARVIS_RESUME_DELAY_MS)
            }
        }
    }

    private fun duckMusicInternal(reason: String) {
        val am = getSystemService(AUDIO_SERVICE) as AudioManager
        val maxVol = am.getStreamMaxVolume(AudioManager.STREAM_MUSIC)
        val curVol = am.getStreamVolume(AudioManager.STREAM_MUSIC)
        if (!duckActive) {
            duckPrevVol = curVol
            duckActive = true
        }
        val prev = if (duckPrevVol >= 0) duckPrevVol else curVol
        val duckTarget = if (prev <= 1) {
            prev
        } else if (cfgDuckTargetStep >= 0) {
            cfgDuckTargetStep.coerceIn(0, prev - 1)
        } else {
            ((maxVol * 0.10).roundToInt()).coerceAtLeast(1).coerceAtMost(prev - 1)
        }
        if (duckTarget < curVol) {
            am.setStreamVolume(AudioManager.STREAM_MUSIC, duckTarget, 0)
        }
        val after = am.getStreamVolume(AudioManager.STREAM_MUSIC)
        val safeReason = reason.replace("'", "").replace("\n", " ")
        notifyJs("if(window.onDuckDiag) window.onDuckDiag({phase:'duck',reason:'$safeReason',volBefore:$curVol,volPrevSaved:$prev,volAfter:$after,volMax:$maxVol});")
    }

    private fun restoreMusicInternal(reason: String) {
        if (!duckActive) return
        val target = duckPrevVol
        duckActive = false
        duckPrevVol = -1
        if (target >= 0) {
            val am = getSystemService(AUDIO_SERVICE) as AudioManager
            val cur = am.getStreamVolume(AudioManager.STREAM_MUSIC)
            val maxVol = am.getStreamMaxVolume(AudioManager.STREAM_MUSIC)
            val clamped = target.coerceIn(0, maxVol)
            if (cur != clamped) {
                am.setStreamVolume(AudioManager.STREAM_MUSIC, clamped, 0)
            }
            val after = am.getStreamVolume(AudioManager.STREAM_MUSIC)
            val safeReason = reason.replace("'", "").replace("\n", " ")
            notifyJs("if(window.onDuckDiag) window.onDuckDiag({phase:'restore',reason:'$safeReason',volBefore:$cur,volRestored:$after,volMax:$maxVol,profile:'$activeProfile'});")
            handler.postDelayed({
                if (!activityDestroyed) {
                    val verifyAm = getSystemService(AUDIO_SERVICE) as AudioManager
                    val verifyVol = verifyAm.getStreamVolume(AudioManager.STREAM_MUSIC)
                    if (verifyVol != after) {
                        notifyJs("if(window.onDuckDiag) window.onDuckDiag({phase:'restore_drift',reason:'$safeReason',expected:$after,actual:$verifyVol,profile:'$activeProfile'});")
                    }
                }
            }, 350L)
        }
    }

    private fun pauseExternalMedia() {
        val audioManager = getSystemService(AUDIO_SERVICE) as AudioManager
        audioManager.dispatchMediaKeyEvent(KeyEvent(KeyEvent.ACTION_DOWN, KeyEvent.KEYCODE_MEDIA_PAUSE))
        audioManager.dispatchMediaKeyEvent(KeyEvent(KeyEvent.ACTION_UP, KeyEvent.KEYCODE_MEDIA_PAUSE))
    }

    private fun returnToKain() {
        pauseExternalMedia()
        try {
            val intent = Intent(this, MainActivity::class.java).apply {
                addFlags(Intent.FLAG_ACTIVITY_REORDER_TO_FRONT or Intent.FLAG_ACTIVITY_SINGLE_TOP)
            }
            startActivity(intent)
        } catch (_: Exception) {
        }
    }

    private fun performGoHome() {
        pauseExternalMedia()
        if (KainAccessibilityService.isConnected.value) {
            val req = KainAccessibilityService.enqueueForApproval(
                AutomationCommand.GlobalAction(GlobalBridgeAction.HOME),
                "Vissza a kezdőképernyőre"
            )
            KainAccessibilityService.approveAndExecute(req.id) { _, _ -> }
        } else {
            try {
                val homeIntent = Intent(Intent.ACTION_MAIN).apply {
                    addCategory(Intent.CATEGORY_HOME)
                    flags = Intent.FLAG_ACTIVITY_NEW_TASK
                }
                startActivity(homeIntent)
            } catch (_: Exception) {
            }
        }
    }

    inner class AndroidAudioBridge {
        @JavascriptInterface
        fun isWakeServiceRunning(): Boolean = KainWakeService.isRunning

        @JavascriptInterface
        fun hasYtEmbedProxy(): Boolean = true

        @JavascriptInterface
        fun startRecording() {
            startRecordingInternal()
        }

        @JavascriptInterface
        fun stopRecording() {
            runOnUiThread {
                finishAndSendRecording(forceSend = true)
            }
        }

        @JavascriptInterface
        fun setJarvisMode(enabled: Boolean, groqKey: String) {
            runOnUiThread {
                jarvisMode = enabled
                handler.removeCallbacks(jarvisRestartRunnable)
                if (enabled) {
                    if (!hasRecordPermission()) {
                        pendingJarvisAfterPermission = true
                        audioPermissionLauncher.launch(Manifest.permission.RECORD_AUDIO)
                        return@runOnUiThread
                    }
                    startWakeServiceIfAllowed()
                    if ((activityVisible || KainWakeService.isRunning) && !isRecording && !ttsSpeaking) {
                        scheduleJarvisListen(450L)
                    }
                } else {
                    restoreMusicInternal("jarvis_off")
                    stopWakeService()
                    if (isRecording) {
                        isRecording = false
                        handler.removeCallbacks(silenceCheckRunnable)
                        stopRecorderSafely()
                    }
                }
            }
        }

        @JavascriptInterface
        fun speak(text: String) {
            runOnUiThread {
                if (ttsReady && text.isNotBlank()) {
                    val cleanText = text.replace(Regex("[*#`_]"), "").trim()
                    if (cleanText.isNotEmpty()) {
                        tts?.speak(cleanText, TextToSpeech.QUEUE_FLUSH, null, "kain_tts")
                    }
                }
            }
        }

        @JavascriptInterface
        fun stopSpeaking() {
            runOnUiThread {
                ttsSpeaking = false
                tts?.stop()
            }
        }

        @JavascriptInterface
        fun duckForCommand(reason: String) {
            runOnUiThread {
                if (!activityDestroyed) duckMusicInternal(reason)
            }
        }

        @JavascriptInterface
        fun restoreFromDuck(reason: String) {
            runOnUiThread {
                if (!activityDestroyed) restoreMusicInternal(reason)
            }
        }

        @JavascriptInterface
        fun isMusicDucked(): Boolean = duckActive

        @JavascriptInterface
        fun getActiveAudioProfile(): String = activeProfile

        @JavascriptInterface
        fun setAudioProfileConfig(json: String) {
            runOnUiThread {
                try {
                    val obj = org.json.JSONObject(json)
                    val prof = if (obj.optString("profile", "internal") == "bluetooth") "bluetooth" else "internal"
                    activeProfile = prof
                    if (prof == "internal") {
                        cfgBaseSpeechRms = PCM_BASE_SPEECH_RMS
                        cfgNoiseMult = 2.65f
                        cfgMinSpeechHits = MIN_SPEECH_HITS
                        cfgSilenceCutMs = SILENCE_CUT_MS
                        cfgDuckTargetStep = -1
                        cfgBtSettleMs = 280L
                    } else {
                        cfgBaseSpeechRms = obj.optDouble("baseSpeechRms", 320.0).toFloat().coerceIn(180f, 1400f)
                        cfgNoiseMult = obj.optDouble("noiseMult", 2.25).toFloat().coerceIn(1.6f, 3.5f)
                        cfgMinSpeechHits = obj.optInt("minSpeechHits", 2).coerceIn(2, 6)
                        cfgSilenceCutMs = obj.optLong("silenceCutMs", 850L).coerceIn(500L, 1600L)
                        cfgDuckTargetStep = obj.optInt("duckTargetStep", 1).coerceIn(-1, 4)
                        cfgBtSettleMs = obj.optLong("settleMs", 380L).coerceIn(250L, 1200L)
                    }
                    val rmsInt = cfgBaseSpeechRms.roundToInt()
                    notifyJs("if(window.onProfileDiag) window.onProfileDiag({profile:'$activeProfile',baseSpeechRms:$rmsInt,minSpeechHits:$cfgMinSpeechHits,silenceCutMs:$cfgSilenceCutMs,duckTargetStep:$cfgDuckTargetStep,settleMs:$cfgBtSettleMs});")
                } catch (_: Exception) {
                }
            }
        }

        @JavascriptInterface
        fun measureMicRms(durationMs: Long) {
            runOnUiThread {
                if (activityDestroyed || calibActive) return@runOnUiThread
                if (!hasRecordPermission()) {
                    notifyJs("if(window.onCalibResult) window.onCalibResult({ok:false,error:'Nincs mikrofon engedély.'});")
                    return@runOnUiThread
                }
                val durClamped = durationMs.coerceIn(1500L, 4500L)
                if (isRecording) {
                    isRecording = false
                    handler.removeCallbacks(jarvisRestartRunnable)
                    handler.removeCallbacks(silenceCheckRunnable)
                    stopRecorderSafely()
                }
                calibActive = true
                Thread {
                    val minBuf = AudioRecord.getMinBufferSize(PCM_SAMPLE_RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT)
                    if (minBuf <= 0) {
                        calibActive = false
                        notifyJs("if(window.onCalibResult) window.onCalibResult({ok:false,error:'AudioRecord init hiba.'});")
                        return@Thread
                    }
                    val rec = createConfiguredAudioRecord(MediaRecorder.AudioSource.VOICE_RECOGNITION, minBuf)
                        ?: createConfiguredAudioRecord(MediaRecorder.AudioSource.MIC, minBuf)
                    if (rec == null) {
                        calibActive = false
                        notifyJs("if(window.onCalibResult) window.onCalibResult({ok:false,error:'Mikrofon nem érhető el.'});")
                        return@Thread
                    }
                    var aecOn = false
                    try {
                        if (AcousticEchoCanceler.isAvailable()) {
                            echoCanceler = AcousticEchoCanceler.create(rec.audioSessionId)?.apply { enabled = true }
                            aecOn = echoCanceler?.enabled == true
                        }
                    } catch (_: Exception) {}
                    val buf = ShortArray(PCM_FRAME_SAMPLES)
                    val rmsList = ArrayList<Float>()
                    var peak = 0f
                    var sum = 0.0
                    var hpfPrevIn = 0f
                    var hpfPrevOut = 0f
                    val start = System.currentTimeMillis()
                    try {
                        rec.startRecording()
                        while (calibActive && !activityDestroyed && System.currentTimeMillis() - start < durClamped) {
                            val n = rec.read(buf, 0, buf.size)
                            if (n <= 0) continue
                            var sq = 0.0
                            for (i in 0 until n) {
                                val raw = buf[i].toFloat()
                                val hp = PCM_HPF_ALPHA * (hpfPrevOut + raw - hpfPrevIn)
                                hpfPrevIn = raw
                                hpfPrevOut = hp
                                sq += (hp * hp).toDouble()
                            }
                            val rms = sqrt(sq / n.toDouble()).toFloat()
                            rmsList.add(rms)
                            sum += rms.toDouble()
                            if (rms > peak) peak = rms
                        }
                    } catch (_: Exception) {
                    } finally {
                        try { rec.stop() } catch (_: Exception) {}
                        try { rec.release() } catch (_: Exception) {}
                        releaseAudioEffects()
                        calibActive = false
                    }
                    val count = rmsList.size
                    val avg = if (count > 0) (sum / count).roundToInt() else 0
                    val sorted = rmsList.sorted()
                    val p25 = if (count > 0) sorted[(count * 0.25).toInt().coerceIn(0, count - 1)].roundToInt() else 0
                    val p90 = if (count > 0) sorted[(count * 0.90).toInt().coerceIn(0, count - 1)].roundToInt() else 0
                    val peakInt = peak.roundToInt()
                    handler.post {
                        notifyJs("if(window.onCalibResult) window.onCalibResult({ok:true,frames:$count,avgRms:$avg,p25Rms:$p25,p90Rms:$p90,peakRms:$peakInt,aecActive:$aecOn});")
                        if (canContinueJarvis() && !isRecording && !ttsSpeaking) scheduleJarvisListen(450L)
                    }
                }.apply {
                    name = "KainMicCalib"
                    isDaemon = true
                    start()
                }
            }
        }

        @JavascriptInterface
        fun holdJarvisListen(delayMs: Long) {
            runOnUiThread {
                if (!jarvisMode || isRecording || ttsSpeaking || activityDestroyed) return@runOnUiThread
                val clamped = delayMs.coerceIn(250L, 12000L)
                scheduleJarvisListen(clamped)
            }
        }

        // Manual fallback strictly for the optional "Külső" button inside the embedded YouTube player.
        @JavascriptInterface
        fun openExternalYouTube(songQuery: String) {
            runOnUiThread {
                if (jarvisMode) startWakeServiceIfAllowed()
                val trimmed = songQuery.trim()
                val url = if (trimmed.isEmpty() || trimmed.equals("youtube", ignoreCase = true)) {
                    "https://www.youtube.com"
                } else {
                    "https://www.youtube.com/results?search_query=${Uri.encode(trimmed)}"
                }

                val ytIntent = Intent(Intent.ACTION_VIEW, Uri.parse(url)).apply {
                    setPackage(YOUTUBE_PKG)
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }

                try {
                    startActivity(ytIntent)
                } catch (_: Exception) {
                    val launchIntent = packageManager.getLaunchIntentForPackage(YOUTUBE_PKG)
                    if (launchIntent != null) {
                        launchIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                        startActivity(launchIntent)
                    } else {
                        notifyJs("if(window.addMsg) window.addMsg('A YouTube alkalmazás nincs telepítve ezen az eszközön.', 'kain');")
                    }
                }
            }
        }

        @JavascriptInterface
        fun executeMultiStep(jsonSteps: String) {
            try {
                val jsonArray = JSONArray(jsonSteps)
                val audioManager = getSystemService(AUDIO_SERVICE) as AudioManager
                val maxVolume = audioManager.getStreamMaxVolume(AudioManager.STREAM_MUSIC)

                fun resolveTargetStep(valueStr: String): Int {
                    val trimmed = valueStr.trim()
                    return if (trimmed.endsWith("%")) {
                        val pct = trimmed.removeSuffix("%").trim().toDoubleOrNull() ?: 0.0
                        ((maxVolume * pct) / 100.0).roundToInt().coerceIn(0, maxVolume)
                    } else {
                        (trimmed.toIntOrNull() ?: 1).coerceIn(0, maxVolume)
                    }
                }

                fun resolveDeltaSteps(valueStr: String): Int {
                    val trimmed = valueStr.trim()
                    return if (trimmed.endsWith("%")) {
                        val pct = trimmed.removeSuffix("%").trim().toDoubleOrNull() ?: 20.0
                        ((maxVolume * pct) / 100.0).roundToInt().coerceAtLeast(1)
                    } else {
                        (trimmed.toIntOrNull() ?: 1).coerceAtLeast(1)
                    }
                }

                fun processStep(index: Int) {
                    if (index >= jsonArray.length()) return
                    val stepObj = jsonArray.getJSONObject(index)
                    val action = stepObj.optString("action")
                    val valueStr = stepObj.optString("value", "").trim()

                    runOnUiThread {
                        when (action) {
                            "close_youtube" -> {
                                restoreMusicInternal("close_youtube")
                                returnToKain()
                                handler.postDelayed({ processStep(index + 1) }, 250L)
                            }
                            "go_home" -> {
                                performGoHome()
                                handler.postDelayed({ processStep(index + 1) }, 350L)
                            }
                            "media_pause" -> {
                                audioManager.dispatchMediaKeyEvent(KeyEvent(KeyEvent.ACTION_DOWN, KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE))
                                audioManager.dispatchMediaKeyEvent(KeyEvent(KeyEvent.ACTION_UP, KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE))
                                handler.postDelayed({ processStep(index + 1) }, 250L)
                            }
                            "set_volume" -> {
                                val wasDucked = duckActive
                                val baseVol = if (wasDucked && duckPrevVol >= 0) duckPrevVol else audioManager.getStreamVolume(AudioManager.STREAM_MUSIC)
                                val before = audioManager.getStreamVolume(AudioManager.STREAM_MUSIC)
                                duckActive = false
                                duckPrevVol = -1
                                val target = resolveTargetStep(valueStr)
                                val fixed = audioManager.isVolumeFixed
                                audioManager.setStreamVolume(AudioManager.STREAM_MUSIC, target, AudioManager.FLAG_SHOW_UI)
                                val after = audioManager.getStreamVolume(AudioManager.STREAM_MUSIC)
                                val safeVal = valueStr.replace('\'', ' ')
                                notifyJs("if(window.onActionDiag) window.onActionDiag({action:'set_volume',value:'$safeVal',volBefore:$before,baseVol:$baseVol,wasDucked:$wasDucked,volTarget:$target,volAfter:$after,volMax:$maxVolume,volumeFixed:$fixed});")
                                handler.postDelayed({ processStep(index + 1) }, 150L)
                            }
                            "volume_up" -> {
                                val wasDucked = duckActive
                                val baseVol = if (wasDucked && duckPrevVol >= 0) duckPrevVol else audioManager.getStreamVolume(AudioManager.STREAM_MUSIC)
                                val before = audioManager.getStreamVolume(AudioManager.STREAM_MUSIC)
                                duckActive = false
                                duckPrevVol = -1
                                val delta = resolveDeltaSteps(valueStr)
                                val target = (baseVol + delta).coerceIn(0, maxVolume)
                                val fixed = audioManager.isVolumeFixed
                                audioManager.setStreamVolume(AudioManager.STREAM_MUSIC, target, AudioManager.FLAG_SHOW_UI)
                                val after = audioManager.getStreamVolume(AudioManager.STREAM_MUSIC)
                                val safeVal = valueStr.replace('\'', ' ')
                                notifyJs("if(window.onActionDiag) window.onActionDiag({action:'volume_up',value:'$safeVal',volBefore:$before,baseVol:$baseVol,wasDucked:$wasDucked,volTarget:$target,volAfter:$after,volMax:$maxVolume,volumeFixed:$fixed});")
                                handler.postDelayed({ processStep(index + 1) }, 150L)
                            }
                            "volume_down" -> {
                                val wasDucked = duckActive
                                val baseVol = if (wasDucked && duckPrevVol >= 0) duckPrevVol else audioManager.getStreamVolume(AudioManager.STREAM_MUSIC)
                                val before = audioManager.getStreamVolume(AudioManager.STREAM_MUSIC)
                                duckActive = false
                                duckPrevVol = -1
                                val delta = resolveDeltaSteps(valueStr)
                                val target = (baseVol - delta).coerceIn(0, maxVolume)
                                val fixed = audioManager.isVolumeFixed
                                audioManager.setStreamVolume(AudioManager.STREAM_MUSIC, target, AudioManager.FLAG_SHOW_UI)
                                val after = audioManager.getStreamVolume(AudioManager.STREAM_MUSIC)
                                val safeVal = valueStr.replace('\'', ' ')
                                notifyJs("if(window.onActionDiag) window.onActionDiag({action:'volume_down',value:'$safeVal',volBefore:$before,baseVol:$baseVol,wasDucked:$wasDucked,volTarget:$target,volAfter:$after,volMax:$maxVolume,volumeFixed:$fixed});")
                                handler.postDelayed({ processStep(index + 1) }, 150L)
                            }
                            "open_package" -> {
                                val packageName = stepObj.optString("package", "")
                                if (packageName.isNotBlank()) {
                                    val intent = packageManager.getLaunchIntentForPackage(packageName)
                                    if (intent != null) {
                                        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                                        startActivity(intent)
                                    }
                                }
                                handler.postDelayed({ processStep(index + 1) }, 400L)
                            }
                            "wait" -> {
                                val waitTime = stepObj.optLong("ms", 0L).coerceIn(0L, 10000L)
                                handler.postDelayed({ processStep(index + 1) }, waitTime)
                            }
                            else -> {
                                handler.postDelayed({ processStep(index + 1) }, 100L)
                            }
                        }
                    }
                }

                handler.post { processStep(0) }
            } catch (_: Exception) {
            }
        }
    }

    private fun createConfiguredAudioRecord(source: Int, minBuf: Int): AudioRecord? {
        return try {
            val bufSize = max(minBuf, PCM_FRAME_SAMPLES * 4)
            val rec = AudioRecord(
                source,
                PCM_SAMPLE_RATE,
                AudioFormat.CHANNEL_IN_MONO,
                AudioFormat.ENCODING_PCM_16BIT,
                bufSize
            )
            if (rec.state == AudioRecord.STATE_INITIALIZED) rec else {
                rec.release()
                null
            }
        } catch (_: SecurityException) {
            null
        } catch (_: Exception) {
            null
        }
    }

    private fun attachAudioEffects(sessionId: Int) {
        releaseAudioEffects()
        try {
            if (AcousticEchoCanceler.isAvailable()) {
                echoCanceler = AcousticEchoCanceler.create(sessionId)?.apply { enabled = true }
            }
        } catch (_: Exception) {
        }
    }

    private fun releaseAudioEffects() {
        try { echoCanceler?.release() } catch (_: Exception) {}
        echoCanceler = null
    }

    private fun encodeWavBytes(pcmBytes: ByteArray): ByteArray {
        val header = ByteBuffer.allocate(44).order(ByteOrder.LITTLE_ENDIAN)
        val totalDataLen = pcmBytes.size + 36
        val byteRate = PCM_SAMPLE_RATE * 2
        header.put("RIFF".toByteArray(Charsets.US_ASCII))
        header.putInt(totalDataLen)
        header.put("WAVE".toByteArray(Charsets.US_ASCII))
        header.put("fmt ".toByteArray(Charsets.US_ASCII))
        header.putInt(16)
        header.putShort(1.toShort()) // PCM
        header.putShort(1.toShort()) // mono
        header.putInt(PCM_SAMPLE_RATE)
        header.putInt(byteRate)
        header.putShort(2.toShort()) // block align
        header.putShort(16.toShort()) // bits per sample
        header.put("data".toByteArray(Charsets.US_ASCII))
        header.putInt(pcmBytes.size)
        return header.array() + pcmBytes
    }

    private fun tryStartPcmCapture(): Boolean {
        val minBuf = AudioRecord.getMinBufferSize(
            PCM_SAMPLE_RATE,
            AudioFormat.CHANNEL_IN_MONO,
            AudioFormat.ENCODING_PCM_16BIT
        )
        if (minBuf <= 0) return false

        var usedSource = "VOICE_RECOGNITION"
        val rec = createConfiguredAudioRecord(MediaRecorder.AudioSource.VOICE_RECOGNITION, minBuf)
            ?: run {
                usedSource = "MIC"
                createConfiguredAudioRecord(MediaRecorder.AudioSource.MIC, minBuf)
            } ?: return false

        attachAudioEffects(rec.audioSessionId)
        try {
            rec.startRecording()
        } catch (_: Exception) {
            releaseAudioEffects()
            try { rec.release() } catch (_: Exception) {}
            return false
        }

        audioRecord = rec
        isRecording = true
        hasSpoken = false
        speechHits = 0
        recordingStartTime = System.currentTimeMillis()
        silenceStartTime = 0L
        pcmForceSend.set(false)
        pcmCaptureActive.set(true)
        notifyJs("if(window.onRecordingStarted) window.onRecordingStarted();")

        captureThread = Thread {
            val rawFrame = ShortArray(PCM_FRAME_SAMPLES)
            val preRoll = ArrayDeque<ByteArray>(PCM_PRE_ROLL_FRAMES + 1)
            val out = ByteArrayOutputStream()
            var hpfPrevIn = 0f
            var hpfPrevOut = 0f
            val usedProfile = activeProfile
            val baseSpeechRms = cfgBaseSpeechRms
            val noiseMultCfg = cfgNoiseMult
            val minSpeechHitsCfg = cfgMinSpeechHits
            val silenceCutMsCfg = cfgSilenceCutMs
            var noiseFloor = minOf(220f, baseSpeechRms * 0.45f)
            var localHasSpoken = false
            var localSpeechHits = 0
            var localSilenceStart = 0L
            var lastMeterTs = 0L
            var peakRms = 0f
            var sumRms = 0.0
            var frameCount = 0
            var maxSpeechHits = 0
            var lastThreshold = baseSpeechRms
            var stopReason = "abort"
            val aecActive = echoCanceler != null

            try {
                while (pcmCaptureActive.get() && !activityDestroyed) {
                    val read = rec.read(rawFrame, 0, rawFrame.size)
                    if (read <= 0) continue

                    val now = System.currentTimeMillis()
                    val elapsed = now - recordingStartTime

                    // Side-chain 1-pole high-pass (~110 Hz) ONLY for VAD RMS detection; recorded voice stays 100% pure
                    var sumSq = 0.0
                    val frameBuf = ByteBuffer.allocate(read * 2).order(ByteOrder.LITTLE_ENDIAN)
                    for (i in 0 until read) {
                        val s = rawFrame[i]
                        frameBuf.putShort(s)
                        val x = s.toFloat()
                        val y = PCM_HPF_ALPHA * (hpfPrevOut + x - hpfPrevIn)
                        hpfPrevIn = x
                        hpfPrevOut = y
                        sumSq += (y * y).toDouble()
                    }
                    val rms = sqrt(sumSq / read.toDouble()).toFloat()

                    // Adaptive music/background floor: drop quickly when quieter, rise smoothly on steady music
                    if (!localHasSpoken) {
                        noiseFloor = if (rms < noiseFloor) {
                            noiseFloor * 0.80f + rms * 0.20f
                        } else {
                            noiseFloor * 0.93f + rms * 0.07f
                        }
                    } else if (rms < noiseFloor * 1.15f) {
                        noiseFloor = noiseFloor * 0.92f + rms * 0.08f
                    }

                    val speechThreshold = max(baseSpeechRms, noiseFloor * noiseMultCfg)
                    lastThreshold = speechThreshold
                    if (rms > peakRms) peakRms = rms
                    sumRms += rms.toDouble()
                    frameCount++
                    val isVoiceFrame = rms > speechThreshold
                    val frameBytes = frameBuf.array()

                    if (now - lastMeterTs >= 90L) {
                        lastMeterTs = now
                        val visualAmp = max(0f, rms - noiseFloor * 0.65f).roundToInt() * 3
                        notifyJs("if(window.onMicAmplitude) window.onMicAmplitude($visualAmp);")
                    }

                    if (isVoiceFrame) {
                        localSpeechHits++
                        if (localSpeechHits > maxSpeechHits) maxSpeechHits = localSpeechHits
                        if (localSpeechHits >= minSpeechHitsCfg) {
                            if (!localHasSpoken) {
                                localHasSpoken = true
                                while (preRoll.isNotEmpty()) {
                                    out.write(preRoll.removeFirst())
                                }
                            }
                            localSilenceStart = 0L
                        }
                    } else if (!localHasSpoken) {
                        localSpeechHits = 0
                    }

                    if (localHasSpoken) {
                        out.write(frameBytes)
                        if (!isVoiceFrame) {
                            if (localSilenceStart == 0L) {
                                localSilenceStart = now
                            } else if (now - localSilenceStart >= silenceCutMsCfg) {
                                stopReason = "silence"
                                break
                            }
                        }
                    } else {
                        preRoll.addLast(frameBytes)
                        while (preRoll.size > PCM_PRE_ROLL_FRAMES) {
                            preRoll.removeFirst()
                        }
                        if (jarvisMode && elapsed >= IDLE_RESTART_MS) {
                            stopReason = "idle"
                            break
                        }
                    }

                    if (elapsed >= MAX_RECORD_MS) {
                        stopReason = "max"
                        break
                    }
                }
            } catch (_: Exception) {
            } finally {
                val forceSend = pcmForceSend.getAndSet(false)
                val shouldSend = forceSend || localHasSpoken
                if (forceSend && !localHasSpoken) {
                    while (preRoll.isNotEmpty()) {
                        out.write(preRoll.removeFirst())
                    }
                }
                val pcmBytes = out.toByteArray()
                pcmCaptureActive.set(false)
                stopAudioRecordOnly()

                handler.post {
                    val stillExpected = isRecording
                    isRecording = false
                    hasSpoken = localHasSpoken
                    if (activityDestroyed || !stillExpected) return@post
                    val durMs = (System.currentTimeMillis() - recordingStartTime).coerceAtLeast(0L)
                    val avgRms = if (frameCount > 0) (sumRms / frameCount).roundToInt() else 0
                    val peakInt = peakRms.roundToInt()
                    val floorInt = noiseFloor.roundToInt()
                    val thrInt = lastThreshold.roundToInt()
                    val am = getSystemService(AUDIO_SERVICE) as AudioManager
                    val volNow = am.getStreamVolume(AudioManager.STREAM_MUSIC)
                    val volMax = am.getStreamMaxVolume(AudioManager.STREAM_MUSIC)
                    val finalStop = if (forceSend) "force" else stopReason
                    if (shouldSend && (forceSend && pcmBytes.size > 3200 || pcmBytes.size > 8000)) {
                        val wavBytes = encodeWavBytes(pcmBytes)
                        val wavSize = wavBytes.size
                        val base64 = Base64.encodeToString(wavBytes, Base64.NO_WRAP)
                        notifyJs("if(window.onPcmCaptureDiag) window.onPcmCaptureDiag({durationMs:$durMs,wavBytes:$wavSize,peakRms:$peakInt,avgRms:$avgRms,noiseFloor:$floorInt,threshold:$thrInt,speechHits:$maxSpeechHits,stopReason:'$finalStop',source:'$usedSource',aecActive:$aecActive,hasSpoken:$localHasSpoken,volNow:$volNow,volMax:$volMax,ducked:$duckActive,duckPrevVol:$duckPrevVol,profile:'$usedProfile'});")
                        notifyJs("if (typeof window.onAudioRecorded === 'function') { window.onAudioRecorded('$base64'); }")
                        if (canContinueJarvis()) {
                            scheduleJarvisListen(JARVIS_AFTER_SEND_MS)
                        }
                    } else {
                        notifyJs("if (typeof window.onAudioRecorded === 'function') { window.onAudioRecorded(''); }")
                        if (canContinueJarvis() && !ttsSpeaking) {
                            scheduleJarvisListen(JARVIS_RESUME_DELAY_MS)
                        }
                    }
                }
            }
        }.apply {
            name = "KainPcmCapture"
            isDaemon = true
            start()
        }
        return true
    }

    private fun stopAudioRecordOnly() {
        releaseAudioEffects()
        val rec = audioRecord
        audioRecord = null
        if (rec != null) {
            try { rec.stop() } catch (_: Exception) {}
            try { rec.release() } catch (_: Exception) {}
        }
    }

    private fun stopRecorderSafely() {
        pcmCaptureActive.set(false)
        stopAudioRecordOnly()
        try {
            mediaRecorder?.stop()
        } catch (_: Exception) {
        }
        try {
            mediaRecorder?.release()
        } catch (_: Exception) {
        }
        mediaRecorder = null
    }

    override fun onDestroy() {
        activityDestroyed = true
        activityVisible = false
        KainWakeService.onStopRequested = null
        calibActive = false
        restoreMusicInternal("destroy")
        stopWakeService()
        handler.removeCallbacksAndMessages(null)
        tts?.stop()
        tts?.shutdown()
        stopRecorderSafely()
        super.onDestroy()
    }
}
