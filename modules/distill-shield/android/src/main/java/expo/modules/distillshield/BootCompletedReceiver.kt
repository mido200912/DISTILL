package expo.modules.distillshield

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/**
 * Restarts ShieldForegroundService after device reboot or app update when
 * shield rules are enabled. Explicitly validates `intent.action` before acting.
 */
class BootCompletedReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context?, intent: Intent?) {
    if (context == null || intent == null) return
    val action = intent.action ?: return
    if (
      action != Intent.ACTION_BOOT_COMPLETED &&
      action != Intent.ACTION_MY_PACKAGE_REPLACED
    ) {
      return
    }

    val config = ShieldPrefsStore.loadConfig(context) ?: return
    if (config.hasAnyEnabledRules()) {
      try {
        ShieldForegroundService.start(context)
      } catch (_: Exception) {
        // Android 14+ may defer FGS starts under extreme background limits
      }
    }
  }
}
