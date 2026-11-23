package expo.modules.distillshield

import android.content.Context
import java.util.UUID
import java.util.concurrent.atomic.AtomicReference

/**
 * Bidirectional event bus connecting background Android services to React Native JS.
 * If JS is currently attached, emits live AND never loses events if JS is dead by
 * buffering into SharedPreferences (`ShieldPrefsStore.enqueueEvent`).
 */
object ShieldEventBus {
  const val EVENT_REELS_BLOCKED = "ON_REELS_BLOCKED"
  const val EVENT_SESSION_EXPIRED = "ON_SESSION_EXPIRED"
  const val EVENT_FRICTION_PASSED = "ON_FRICTION_PASSED"
  const val EVENT_FRICTION_CANCELLED = "ON_FRICTION_CANCELLED"
  const val EVENT_STRICT_MODE_BLOCKED = "ON_STRICT_MODE_BLOCKED"

  private val liveEmitter = AtomicReference<((PendingShieldEvent) -> Unit)?>(null)

  fun attachEmitter(emitter: ((PendingShieldEvent) -> Unit)?) {
    liveEmitter.set(emitter)
  }

  fun emit(
    context: Context,
    type: String,
    packageName: String,
    durationSec: Int = 0,
    timestamp: Long = System.currentTimeMillis(),
  ) {
    val event = PendingShieldEvent(
      id = "nevt_${UUID.randomUUID()}",
      type = type,
      packageName = packageName,
      durationSec = durationSec.coerceAtLeast(0),
      timestamp = timestamp,
    )

    val emitter = liveEmitter.get()
    if (emitter != null) {
      try {
        emitter.invoke(event)
        return
      } catch (_: Exception) {
        // Fall through to persistent offline queue if JS bridge detached mid-call
      }
    }

    ShieldPrefsStore.enqueueEvent(context, event)
  }
}
