package com.kain.assistant

import android.annotation.SuppressLint
import android.graphics.Color
import android.os.Bundle
import android.webkit.WebView
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.Surface
import androidx.compose.ui.Modifier
import com.kain.assistant.core.automation.KainAccessibilityService
import com.kain.assistant.core.automation.KainWebBridge
import com.kain.assistant.ui.main.KainScreen
import com.kain.assistant.ui.theme.KainColors
import com.kain.assistant.ui.theme.KainTheme

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.dark(Color.TRANSPARENT),
            navigationBarStyle = SystemBarStyle.dark(Color.TRANSPARENT)
        )
        setContent {
            KainTheme {
                Surface(
                    modifier = Modifier.fillMaxSize(),
                    color = KainColors.VoidBlack
                ) {
                    KainScreen()
                }
            }
        }
    }

    override fun onResume() {
        super.onResume()
        KainAccessibilityService.refreshConnectionState()
    }

    /**
     * WebView-alapú KAIN felület csatlakoztatása a Kisegítő lehetőségek hídhoz.
     * Csak megbízható (pl. saját) webes originre engedélyezd a JavaScript interfészt!
     */
    @SuppressLint("SetJavaScriptEnabled")
    fun attachKainWebBridge(
        webView: WebView,
        onAutomationResult: (success: Boolean, message: String) -> Unit = { _, _ -> }
    ) {
        webView.settings.javaScriptEnabled = true
        webView.settings.domStorageEnabled = true
        webView.addJavascriptInterface(
            KainWebBridge(
                context = applicationContext,
                onResult = onAutomationResult
            ),
            "KainAndroidBridge"
        )
    }
}
