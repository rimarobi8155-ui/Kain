package com.kain.assistant.core

import android.accessibilityservice.AccessibilityService
import android.accessibilityservice.GestureDescription
import android.content.Context
import android.content.Intent
import android.graphics.Path
import android.provider.Settings
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import java.util.UUID

enum class ScrollDirection {
    UP,
    DOWN,
    LEFT,
    RIGHT
}

enum class GlobalBridgeAction(val systemConstant: Int, val label: String) {
    BACK(AccessibilityService.GLOBAL_ACTION_BACK, "Vissza gomb"),
    HOME(AccessibilityService.GLOBAL_ACTION_HOME, "Kezdőképernyő"),
    RECENTS(AccessibilityService.GLOBAL_ACTION_RECENTS, "Legutóbbi alkalmazások"),
    NOTIFICATIONS(AccessibilityService.GLOBAL_ACTION_NOTIFICATIONS, "Értesítési sáv")
}

sealed interface AutomationCommand {
    val description: String

    data class Tap(
        val x: Float,
        val y: Float,
        val durationMs: Long = 80L,
        override val description: String = "Koppintás (${x.toInt()}, ${y.toInt()})"
    ) : AutomationCommand

    data class Swipe(
        val startX: Float,
        val startY: Float,
        val endX: Float,
        val endY: Float,
        val durationMs: Long = 360L,
        override val description: String =
            "Húzás (${startX.toInt()}, ${startY.toInt()}) → (${endX.toInt()}, ${endY.toInt()})"
    ) : AutomationCommand

    data class Scroll(
        val direction: ScrollDirection,
        override val description: String = when (direction) {
            ScrollDirection.DOWN -> "Görgetés lefelé"
            ScrollDirection.UP -> "Görgetés felfelé"
            ScrollDirection.LEFT -> "Görgetés balra"
            ScrollDirection.RIGHT -> "Görgetés jobbra"
        }
    ) : AutomationCommand

    data class ClickText(
        val text: String,
        override val description: String = "Elem megnyomása: „$text”"
    ) : AutomationCommand

    data class GlobalAction(
        val action: GlobalBridgeAction,
        override val description: String = action.label
    ) : AutomationCommand

    data class Sequence(
        val steps: List<AutomationCommand>,
        val delayBetweenMs: Long = 450L,
        override val description: String = "Automatizmus (${steps.size} lépés)"
    ) : AutomationCommand
}

data class PendingAutomationRequest(
    val id: String = UUID.randomUUID().toString(),
    val command: AutomationCommand,
    val source: String = "Webes felület",
    val createdAtMs: Long = System.currentTimeMillis()
)

/**
 * Kisegítő lehetőségek (AccessibilityService) híd a KAIN automatizmusokhoz.
 * Minden képernyőérintés csak explicit felhasználói jóváhagyás után fut le.
 */
class KainAccessibilityService : AccessibilityService() {

    private val serviceScope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)

    override fun onServiceConnected() {
        super.onServiceConnected()
        activeInstance = this
        _isConnected.value = true
        _lastStatusMessage.value = "Kisegítő lehetőségek híd aktív."
    }

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        // Eseményfigyelés igény szerint bővíthető (pl. aktív csomagnév/ablakváltás ellenőrzéséhez).
    }

    override fun onInterrupt() {
        _lastStatusMessage.value = "A Kisegítő lehetőségek szolgáltatás megszakadt."
    }

    override fun onUnbind(intent: Intent?): Boolean {
        if (activeInstance === this) {
            activeInstance = null
        }
        _isConnected.value = false
        _pendingRequest.value = null
        _lastStatusMessage.value = "A Kisegítő lehetőségek híd lekapcsolódott."
        return super.onUnbind(intent)
    }

    override fun onDestroy() {
        serviceScope.cancel()
        if (activeInstance === this) {
            activeInstance = null
        }
        _isConnected.value = false
        super.onDestroy()
    }

    fun executeCommand(
        command: AutomationCommand,
        onComplete: (success: Boolean, message: String) -> Unit
    ) {
        when (command) {
            is AutomationCommand.Tap -> performTap(command.x, command.y, command.durationMs, onComplete)
            is AutomationCommand.Swipe -> performSwipe(
                command.startX,
                command.startY,
                command.endX,
                command.endY,
                command.durationMs,
                onComplete
            )
            is AutomationCommand.Scroll -> performScrollDirection(command.direction, onComplete)
            is AutomationCommand.ClickText -> clickNodeByText(command.text, onComplete)
            is AutomationCommand.GlobalAction -> {
                val ok = performGlobalAction(command.action.systemConstant)
                val msg = if (ok) {
                    "${command.action.label} végrehajtva."
                } else {
                    "Nem sikerült végrehajtani: ${command.action.label}."
                }
                _lastStatusMessage.value = msg
                onComplete(ok, msg)
            }
            is AutomationCommand.Sequence -> executeSequence(command, onComplete)
        }
    }

    private fun performTap(
        x: Float,
        y: Float,
        durationMs: Long,
        onComplete: (Boolean, String) -> Unit
    ) {
        val metrics = resources.displayMetrics
        val safeX = x.coerceIn(1f, (metrics.widthPixels - 1).coerceAtLeast(1).toFloat())
        val safeY = y.coerceIn(1f, (metrics.heightPixels - 1).coerceAtLeast(1).toFloat())

        val path = Path().apply {
            moveTo(safeX, safeY)
        }
        val stroke = GestureDescription.StrokeDescription(
            path,
            0L,
            durationMs.coerceIn(40L, 600L)
        )
        val gesture = GestureDescription.Builder().addStroke(stroke).build()

        val dispatched = dispatchGesture(
            gesture,
            object : GestureResultCallback() {
                override fun onCompleted(gestureDescription: GestureDescription?) {
                    val msg = "Koppintás végrehajtva (${safeX.toInt()}, ${safeY.toInt()})."
                    _lastStatusMessage.value = msg
                    onComplete(true, msg)
                }

                override fun onCancelled(gestureDescription: GestureDescription?) {
                    val msg = "A koppintás megszakadt."
                    _lastStatusMessage.value = msg
                    onComplete(false, msg)
                }
            },
            null
        )

        if (!dispatched) {
            onComplete(false, "A rendszer nem engedélyezte a koppintás elindítását.")
        }
    }

    private fun performSwipe(
        startX: Float,
        startY: Float,
        endX: Float,
        endY: Float,
        durationMs: Long,
        onComplete: (Boolean, String) -> Unit
    ) {
        val metrics = resources.displayMetrics
        val maxW = (metrics.widthPixels - 1).coerceAtLeast(1).toFloat()
        val maxH = (metrics.heightPixels - 1).coerceAtLeast(1).toFloat()

        val sx = startX.coerceIn(1f, maxW)
        val sy = startY.coerceIn(1f, maxH)
        val ex = endX.coerceIn(1f, maxW)
        val ey = endY.coerceIn(1f, maxH)

        val path = Path().apply {
            moveTo(sx, sy)
            lineTo(ex, ey)
        }
        val stroke = GestureDescription.StrokeDescription(
            path,
            0L,
            durationMs.coerceIn(120L, 2000L)
        )
        val gesture = GestureDescription.Builder().addStroke(stroke).build()

        val dispatched = dispatchGesture(
            gesture,
            object : GestureResultCallback() {
                override fun onCompleted(gestureDescription: GestureDescription?) {
                    val msg = "Görgetés/húzás sikeresen végrehajtva."
                    _lastStatusMessage.value = msg
                    onComplete(true, msg)
                }

                override fun onCancelled(gestureDescription: GestureDescription?) {
                    val msg = "A húzási gesztus megszakadt."
                    _lastStatusMessage.value = msg
                    onComplete(false, msg)
                }
            },
            null
        )

        if (!dispatched) {
            onComplete(false, "A rendszer elutasította a húzási gesztust.")
        }
    }

    private fun performScrollDirection(
        direction: ScrollDirection,
        onComplete: (Boolean, String) -> Unit
    ) {
        val metrics = resources.displayMetrics
        val w = metrics.widthPixels.toFloat()
        val h = metrics.heightPixels.toFloat()

        val (sx, sy, ex, ey) = when (direction) {
            ScrollDirection.DOWN -> listOf(w * 0.5f, h * 0.72f, w * 0.5f, h * 0.28f)
            ScrollDirection.UP -> listOf(w * 0.5f, h * 0.28f, w * 0.5f, h * 0.72f)
            ScrollDirection.RIGHT -> listOf(w * 0.80f, h * 0.5f, w * 0.20f, h * 0.5f)
            ScrollDirection.LEFT -> listOf(w * 0.20f, h * 0.5f, w * 0.80f, h * 0.5f)
        }
        performSwipe(sx, sy, ex, ey, 380L, onComplete)
    }

    private fun clickNodeByText(
        queryText: String,
        onComplete: (Boolean, String) -> Unit
    ) {
        val root = rootInActiveWindow
        if (root == null) {
            onComplete(false, "Nem érhető el az aktív képernyő tartalma.")
            return
        }

        val matches = root.findAccessibilityNodeInfosByText(queryText)
        val clicked = matches?.firstOrNull { node ->
            val target = findClickableAncestor(node)
            if (target != null) {
                target.performAction(AccessibilityNodeInfo.ACTION_CLICK)
            } else {
                false
            }
        } != null

        val msg = if (clicked) {
            "Rákattintottam a(z) „$queryText” elemre."
        } else {
            "Nem találtam kattintható elemet „$queryText” szöveggel."
        }
        _lastStatusMessage.value = msg
        onComplete(clicked, msg)
    }

    private fun findClickableAncestor(start: AccessibilityNodeInfo): AccessibilityNodeInfo? {
        var current: AccessibilityNodeInfo? = start
        var depth = 0
        while (current != null && depth < 6) {
            if (current.isClickable) return current
            current = current.parent
            depth++
        }
        return null
    }

    private fun executeSequence(
        sequence: AutomationCommand.Sequence,
        onComplete: (Boolean, String) -> Unit
    ) {
        val steps = sequence.steps.take(MAX_SEQUENCE_STEPS)
        if (steps.isEmpty()) {
            onComplete(false, "Az automatizmus nem tartalmaz végrehajtható lépést.")
            return
        }

        serviceScope.launch {
            var completedCount = 0
            for (step in steps) {
                if (step is AutomationCommand.Sequence) continue
                var stepOk = false
                var finished = false
                executeCommand(step) { ok, _ ->
                    stepOk = ok
                    finished = true
                }
                val startWait = System.currentTimeMillis()
                while (!finished && System.currentTimeMillis() - startWait < 3000L) {
                    delay(40L)
                }
                if (stepOk) {
                    completedCount++
                }
                delay(sequence.delayBetweenMs.coerceIn(150L, 3000L))
            }
            val msg = "Automatizmus lefutott: $completedCount/${steps.size} lépés sikeres."
            _lastStatusMessage.value = msg
            onComplete(completedCount == steps.size, msg)
        }
    }

    companion object {
        private const val MAX_SEQUENCE_STEPS = 12

        @Volatile
        private var activeInstance: KainAccessibilityService? = null

        private val _isConnected = MutableStateFlow(false)
        val isConnected: StateFlow<Boolean> = _isConnected.asStateFlow()

        private val _pendingRequest = MutableStateFlow<PendingAutomationRequest?>(null)
        val pendingRequest: StateFlow<PendingAutomationRequest?> = _pendingRequest.asStateFlow()

        private val _lastStatusMessage = MutableStateFlow("Kisegítő lehetőségek híd nincs engedélyezve.")
        val lastStatusMessage: StateFlow<String> = _lastStatusMessage.asStateFlow()

        fun refreshConnectionState() {
            _isConnected.value = activeInstance != null
        }

        /**
         * Művelet jóváhagyási sorba helyezése. Nem hajtja végre automatikusan.
         */
        fun enqueueForApproval(
            command: AutomationCommand,
            source: String = "Webes felület"
        ): PendingAutomationRequest {
            val request = PendingAutomationRequest(
                command = command,
                source = source
            )
            _pendingRequest.value = request
            _lastStatusMessage.value = "Jóváhagyásra vár: ${command.description}"
            return request
        }

        /**
         * Csak akkor hajtja végre a műveletet, ha az azonosító megegyezik a jóváhagyásra váró kéréssel.
         * Egyszeri felhasználású: végrehajtás előtt törli a várakozó kérést.
         */
        fun approveAndExecute(
            requestId: String,
            onComplete: (success: Boolean, message: String) -> Unit
        ): Boolean {
            val pending = _pendingRequest.value ?: run {
                onComplete(false, "Nincs jóváhagyásra váró művelet.")
                return false
            }
            if (pending.id != requestId) {
                onComplete(false, "Érvénytelen vagy lejárt művelet-azonosító.")
                return false
            }

            val service = activeInstance ?: run {
                _pendingRequest.value = null
                onComplete(false, "A Kisegítő lehetőségek engedély nincs bekapcsolva.")
                return false
            }

            _pendingRequest.value = null
            service.executeCommand(pending.command, onComplete)
            return true
        }

        fun cancelPending(requestId: String? = null) {
            val current = _pendingRequest.value ?: return
            if (requestId == null || current.id == rnequestId) {
                _pendingRequest.value = null
                _lastStatusMessage.value = "A kért művelet elutasítva."
            }
        }

        fun openAccessibilitySettings(context: Context) {
            val intent = Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(intent)
        }        fun tapNow(x: Float, y: Float) {
            activeInstance?.executeCommand(AutomationCommand.Tap(x, y)) { _, _ -> }
        }
        
    }
}
