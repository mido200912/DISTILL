package expo.modules.distillshield

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class DistillShieldModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("DistillShield")

    Events("onShieldEvent")

    OnStartObserving {
      ShieldEventBus.attachEmitter { event ->
        sendEvent("onShieldEvent", event.toMap())
      }
    }

    OnStopObserving {
      ShieldEventBus.attachEmitter(null)
    }

    OnDestroy {
      ShieldEventBus.attachEmitter(null)
    }

    AsyncFunction("syncShieldConfig") { serializedJson: String ->
      val ctx = appContext.reactContext ?: return@AsyncFunction false
      val saved = ShieldPrefsStore.saveConfigJson(ctx, serializedJson)
      if (saved) {
        val config = ShieldPrefsStore.loadConfig(ctx)
        if (config != null && config.hasAnyEnabledRules()) {
          try {
            ShieldForegroundService.start(ctx)
          } catch (_: Exception) {
          }
        } else {
          ShieldForegroundService.stop(ctx)
        }
      }
      saved
    }

    AsyncFunction("syncPinHash") { pinHash: String?, pinSalt: String? ->
      val ctx = appContext.reactContext ?: return@AsyncFunction false
      ShieldPrefsStore.savePinHashAndSalt(ctx, pinHash, pinSalt)
    }

    AsyncFunction("verifyStrictModePin") { candidatePin: String ->
      val ctx = appContext.reactContext ?: return@AsyncFunction mapOf(
        "ok" to false,
        "lockedUntilMs" to null,
        "failedAttempts" to 0,
      )
      val res = StrictModeGuard.verifyPinConstantTime(ctx, candidatePin)
      if (res.ok) {
        ShieldPrefsStore.clearStrictLockInConfig(ctx)
      }
      mapOf(
        "ok" to res.ok,
        "lockedUntilMs" to res.lockedUntilMs?.toDouble(),
        "failedAttempts" to res.failedAttempts,
      )
    }

    AsyncFunction("drainPendingEvents") {
      val ctx = appContext.reactContext ?: return@AsyncFunction emptyList<Map<String, Any>>()
      ShieldPrefsStore.drainPendingEvents(ctx).map { it.toMap() }
    }

    AsyncFunction("getDailyUsageStats") { dateIso: String ->
      val ctx = appContext.reactContext ?: return@AsyncFunction emptyList<Map<String, Any>>()
      UsageTracker.getDailyUsageStats(ctx, dateIso)
    }

    AsyncFunction("getInstalledLaunchableApps") {
      val ctx = appContext.reactContext ?: return@AsyncFunction emptyList<Map<String, String>>()
      UsageTracker.getInstalledLaunchableApps(ctx)
    }

    AsyncFunction("getPermissionStatus") {
      val ctx = appContext.reactContext ?: return@AsyncFunction mapOf(
        "usageAccess" to false,
        "overlay" to false,
        "accessibility" to false,
        "batteryOptimizationExempt" to false,
      )
      UsageTracker.getPermissionStatus(ctx)
    }

    AsyncFunction("startShieldService") {
      val ctx = appContext.reactContext ?: return@AsyncFunction false
      try {
        ShieldForegroundService.start(ctx)
        true
      } catch (_: Exception) {
        false
      }
    }

    AsyncFunction("stopShieldService") {
      val ctx = appContext.reactContext ?: return@AsyncFunction false
      ShieldForegroundService.stop(ctx)
      true
    }

    AsyncFunction("openUsageAccessSettings") {
      val ctx = appContext.reactContext ?: return@AsyncFunction false
      UsageTracker.openUsageAccessSettings(ctx)
    }

    AsyncFunction("openOverlaySettings") {
      val ctx = appContext.reactContext ?: return@AsyncFunction false
      UsageTracker.openOverlaySettings(ctx)
    }

    AsyncFunction("openAccessibilitySettings") {
      val ctx = appContext.reactContext ?: return@AsyncFunction false
      UsageTracker.openAccessibilitySettings(ctx)
    }

    AsyncFunction("openBatteryOptimizationSettings") {
      val ctx = appContext.reactContext ?: return@AsyncFunction false
      UsageTracker.openBatteryOptimizationSettings(ctx)
    }

    AsyncFunction("openDigitalWellbeingOrGrayscaleSettings") {
      val ctx = appContext.reactContext ?: return@AsyncFunction false
      UsageTracker.openGrayscaleOrWellbeingSettings(ctx)
    }
  }
}
