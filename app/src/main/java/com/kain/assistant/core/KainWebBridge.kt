package com.kain.assistant.core

import android.content.Context
import android.webkit.JavascriptInterface
import org.json.JSONArray
import org.json.JSONObject

/**
 * WebView JavaScript híd a KAIN webes felület és az Android AccessibilityService között.
 * Csatolás: webView.addJavascriptInterface(KainWebBridge(context), "KainAndroidBridge")
 *
 * Biztonsági modell:
 * - A requestAction() kizárólag jóváhagyási sorba teszi a parancsot.
 * - A képernyőérintés csak az approveAndExecuteAction(actionId) hívása után fut le.
 */
class KainWebBridge(
    private val context: Context,
    private val onResult: ((success: Boolean, message: String) -> Unit)? = null
) {

    @JavascriptInterface
    fun isAccessibilityConnected(): Boolean {
        KainAccessibilityService.refreshConnectionState()
        return KainAccessibilityService.isConnected.value
    }

    @JavascriptInterface
    fun openAccessibilitySettings() {
        KainAccessibilityService.openAccessibilitySettings(context)
    }

    @JavascriptInterface
    fun getScreenSizeJson(): String {
        val metrics = context.resources.displayMetrics
        return JSONObject().apply {
            put("width", metrics.widthPixels)
            put("height", metrics.heightPixels)
        }.toString()
    }

    /**
     * Példa JSON bemenetek:
     * { "type": "tap", "x": 540, "y": 1200 }
     * { "type": "scroll", "direction": "down" }
     * { "type": "swipe", "startX": 540, "startY": 1600, "endX": 540, "endY": 500, "durationMs": 380 }
     * { "type": "click_text", "text": "Tovább" }
     * { "type": "global_action", "action": "back" }
     * { "type": "sequence", "delayBetweenMs": 500, "steps": [ ... ] }
     */
    @JavascriptInterface
    fun requestAction(jsonPayload: String): String {
        val command = parseCommand(jsonPayload)
            ?: return JSONObject().apply {
                put("accepted", false)
                put("error", "Érvénytelen vagy nem támogatott automatizmus JSON.")
            }.toString()

        val request = KainAccessibilityService.enqueueForApproval(
            command = command,
            source = "Webes felület"
        )

        return JSONObject().apply {
            put("accepted", true)
            put("actionId", request.id)
            put("description", request.command.description)
            put("requiresApproval", true)
        }.toString()
    }

    @JavascriptInterface
    fun approveAndExecuteAction(actionId: String): Boolean {
        return KainAccessibilityService.approveAndExecute(actionId) { success, message ->
            onResult?.invoke(success, message)
        }
    }

    @JavascriptInterface
    fun cancelPendingAction(actionId: String) {
        KainAccessibilityService.cancelPending(actionId)
    }    @JavascriptInterface
    fun playFirstYouTubeVideoAfterDelay(delayMs: Long) {
        android.os.Handler(android.os.Looper.getMainLooper()).postDelayed({
            val metrics = context.resources.displayMetrics
            // Fekvő tableten a bal/középső első videó kártya közepe:
            val tapX = (metrics.widthPixels * 0.35f)
            val tapY = (metrics.heightPixels * 0.42f)
            val cmd = AutomationCommand.Tap(tapX, tapY, 100L)
            val req = KainAccessibilityService.enqueueForApproval(cmd, "YouTube AutoPlay")
            KainAccessibilityService.approveAndExecute(req.id) { _, _ -> }
        }, delayMs.coerceIn(1000L, 10000L))
    }


    private fun parseCommand(rawJson: String): AutomationCommand? {
        return try {
            val json = JSONObject(rawJson)
            parseCommandObject(json, allowNestedSequence = true)
        } catch (_: Exception) {
            null
        }
    }

    private fun parseCommandObject(
        json: JSONObject,
        allowNestedSequence: Boolean
    ): AutomationCommand? {
        return when (json.optString("type").lowercase()) {
            "tap" -> {
                val x = json.optDouble("x", Double.NaN)
                val y = json.optDouble("y", Double.NaN)
                if (x.isNaN() || y.isNaN() || x < 0 || y < 0) return null
                val duration = json.optLong("durationMs", 80L).coerceIn(40L, 600L)
                AutomationCommand.Tap(x.toFloat(), y.toFloat(), duration)
            }

            "swipe" -> {
                val sx = json.optDouble("startX", Double.NaN)
                val sy = json.optDouble("startY", Double.NaN)
                val ex = json.optDouble("endX", Double.NaN)
                val ey = json.optDouble("endY", Double.NaN)
                if (listOf(sx, sy, ex, ey).any { it.isNaN() || it < 0 }) return null
                val duration = json.optLong("durationMs", 360L).coerceIn(120L, 2000L)
                AutomationCommand.Swipe(
                    sx.toFloat(),
                    sy.toFloat(),
                    ex.toFloat(),
                    ey.toFloat(),
                    duration
                )
            }

            "scroll" -> {
                val direction = when (json.optString("direction").lowercase()) {
                    "up" -> ScrollDirection.UP
                    "down" -> ScrollDirection.DOWN
                    "left" -> ScrollDirection.LEFT
                    "right" -> ScrollDirection.RIGHT
                    else -> return null
                }
                AutomationCommand.Scroll(direction)
            }

            "click_text" -> {
                val text = json.optString("text").trim()
                if (text.isEmpty() || text.length > 120) return null
                AutomationCommand.ClickText(text)
            }

            "global_action" -> {
                val action = when (json.optString("action").lowercase()) {
                    "back" -> GlobalBridgeAction.BACK
                    "home" -> GlobalBridgeAction.HOME
                    "recents" -> GlobalBridgeAction.RECENTS
                    "notifications" -> GlobalBridgeAction.NOTIFICATIONS
                    else -> return null
                }
                AutomationCommand.GlobalAction(action)
            }

            "sequence" -> {
                if (!allowNestedSequence) return null
                val stepsArray: JSONArray = json.optJSONArray("steps") ?: return null
                val parsedSteps = mutableListOf<AutomationCommand>()
                val limit = stepsArray.length().coerceAtMost(12)
                for (i in 0 until limit) {
                    val stepObj = stepsArray.optJSONObject(i) ?: continue
                    val stepCmd = parseCommandObject(stepObj, allowNestedSequence = false)
                        ?: continue
                    parsedSteps.add(stepCmd)
                }
                if (parsedSteps.isEmpty()) return null
                val delayMs = json.optLong("delayBetweenMs", 450L).coerceIn(150L, 3000L)
                AutomationCommand.Sequence(parsedSteps, delayMs)
            }

            else -> null
        }
    }
}
