package expo.modules.distillshield

import android.app.AppOpsManager
import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.os.Process
import android.provider.Settings
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Locale

object UsageTracker {

  fun hasUsageStatsPermission(context: Context): Boolean {
    val appOps = context.getSystemService(Context.APP_OPS_SERVICE) as? AppOpsManager
      ?: return false
    val mode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      appOps.unsafeCheckOpNoThrow(
        AppOpsManager.OPSTR_GET_USAGE_STATS,
        Process.myUid(),
        context.packageName,
      )
    } else {
      @Suppress("DEPRECATION")
      appOps.checkOpNoThrow(
        AppOpsManager.OPSTR_GET_USAGE_STATS,
        Process.myUid(),
        context.packageName,
      )
    }
    return mode == AppOpsManager.MODE_ALLOWED
  }

  fun hasOverlayPermission(context: Context): Boolean = Settings.canDrawOverlays(context)

  fun isAccessibilityServiceEnabled(context: Context): Boolean {
    val expected = ComponentName(context, ReelsBlockerAccessibilityService::class.java)
    val enabledServices = Settings.Secure.getString(
      context.contentResolver,
      Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES,
    ) ?: return false

    return enabledServices
      .split(':')
      .mapNotNull { ComponentName.unflattenFromString(it) }
      .any { it == expected }
  }

  fun isIgnoringBatteryOptimizations(context: Context): Boolean {
    val pm = context.getSystemService(Context.POWER_SERVICE) as? PowerManager ?: return false
    return pm.isIgnoringBatteryOptimizations(context.packageName)
  }

  fun getPermissionStatus(context: Context): Map<String, Boolean> = mapOf(
    "usageAccess" to hasUsageStatsPermission(context),
    "overlay" to hasOverlayPermission(context),
    "accessibility" to isAccessibilityServiceEnabled(context),
    "batteryOptimizationExempt" to isIgnoringBatteryOptimizations(context),
  )

  /**
   * Computes accurate foreground screen time (seconds) and app open counts for `dateIso`
   * using UsageStatsManager `queryEvents`. Returns empty list if Usage Access is not granted.
   */
  fun getDailyUsageStats(context: Context, dateIso: String): List<Map<String, Any>> {
    if (!hasUsageStatsPermission(context)) return emptyList()
    val usm = context.getSystemService(Context.USAGE_STATS_SERVICE) as? UsageStatsManager
      ?: return emptyList()

    val (startMs, endMs) = resolveDateRangeMs(dateIso)
    val usageEvents = usm.queryEvents(startMs, endMs) ?: return emptyList()

    val activeStart = mutableMapOf<String, Long>()
    val totalMs = mutableMapOf<String, Long>()
    val openCounts = mutableMapOf<String, Int>()
    val event = UsageEvents.Event()

    while (usageEvents.hasNextEvent()) {
      usageEvents.getNextEvent(event)
      val pkg = event.packageName ?: continue
      if (pkg == context.packageName) continue

      val isResumed = event.eventType == UsageEvents.Event.ACTIVITY_RESUMED ||
        @Suppress("DEPRECATION") (event.eventType == UsageEvents.Event.MOVE_TO_FOREGROUND)
      val isPaused = event.eventType == UsageEvents.Event.ACTIVITY_PAUSED ||
        @Suppress("DEPRECATION") (event.eventType == UsageEvents.Event.MOVE_TO_BACKGROUND)

      if (isResumed) {
        activeStart[pkg] = event.timeStamp
        openCounts[pkg] = (openCounts[pkg] ?: 0) + 1
      } else if (isPaused) {
        val started = activeStart.remove(pkg)
        if (started != null && event.timeStamp > started) {
          totalMs[pkg] = (totalMs[pkg] ?: 0L) + (event.timeStamp - started)
        }
      }
    }

    // Close still-foreground session up to `endMs`
    val nowClamped = minOf(System.currentTimeMillis(), endMs)
    for ((pkg, started) in activeStart) {
      if (nowClamped > started) {
        totalMs[pkg] = (totalMs[pkg] ?: 0L) + (nowClamped - started)
      }
    }

    val pm = context.packageManager
    val allPkgs = (totalMs.keys + openCounts.keys)
    return allPkgs
      .map { pkg ->
        val label = try {
          val appInfo = pm.getApplicationInfo(pkg, 0)
          pm.getApplicationLabel(appInfo).toString()
        } catch (_: Exception) {
          pkg
        }
        val seconds = ((totalMs[pkg] ?: 0L) / 1000L).toInt().coerceAtLeast(0)
        val opens = (openCounts[pkg] ?: 0).coerceAtLeast(0)
        mapOf(
          "packageName" to pkg,
          "appLabel" to label,
          "durationSec" to seconds,
          "openCount" to opens,
        )
      }
      .filter { (it["durationSec"] as Int) > 0 || (it["openCount"] as Int) > 0 }
      .sortedByDescending { it["durationSec"] as Int }
  }

  fun getInstalledLaunchableApps(context: Context): List<Map<String, String>> {
    val pm = context.packageManager
    val intent = Intent(Intent.ACTION_MAIN, null).apply {
      addCategory(Intent.CATEGORY_LAUNCHER)
    }
    val resolved = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      pm.queryIntentActivities(intent, PackageManager.ResolveInfoFlags.of(0L))
    } else {
      @Suppress("DEPRECATION")
      pm.queryIntentActivities(intent, 0)
    }

    val seen = mutableSetOf<String>()
    return resolved
      .mapNotNull { info ->
        val pkg = info.activityInfo?.packageName ?: return@mapNotNull null
        if (pkg == context.packageName || !seen.add(pkg)) return@mapNotNull null
        val label = info.loadLabel(pm)?.toString()?.trim().orEmpty().ifEmpty { pkg }
        mapOf("packageName" to pkg, "appLabel" to label)
      }
      .sortedBy { it["appLabel"]?.lowercase(Locale.US) ?: "" }
  }

  fun queryCurrentForegroundPackage(context: Context): String? {
    if (!hasUsageStatsPermission(context)) return null
    val usm = context.getSystemService(Context.USAGE_STATS_SERVICE) as? UsageStatsManager
      ?: return null
    val end = System.currentTimeMillis()
    val start = end - 15_000L
    val events = usm.queryEvents(start, end) ?: return null
    val ev = UsageEvents.Event()
    var latestPkg: String? = null
    while (events.hasNextEvent()) {
      events.getNextEvent(ev)
      val isResumed = ev.eventType == UsageEvents.Event.ACTIVITY_RESUMED ||
        @Suppress("DEPRECATION") (ev.eventType == UsageEvents.Event.MOVE_TO_FOREGROUND)
      if (isResumed) {
        latestPkg = ev.packageName
      }
    }
    return latestPkg
  }

  fun openUsageAccessSettings(context: Context): Boolean =
    launchSafeIntent(context, Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS))

  fun openOverlaySettings(context: Context): Boolean {
    val pkgIntent = Intent(
      Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
      Uri.parse("package:${context.packageName}"),
    )
    return launchSafeIntent(context, pkgIntent) ||
      launchSafeIntent(context, Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION))
  }

  fun openAccessibilitySettings(context: Context): Boolean =
    launchSafeIntent(context, Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS))

  fun openBatteryOptimizationSettings(context: Context): Boolean {
    val direct = Intent(
      Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS,
      Uri.parse("package:${context.packageName}"),
    )
    return launchSafeIntent(context, direct) ||
      launchSafeIntent(context, Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS))
  }

  fun openGrayscaleOrWellbeingSettings(context: Context): Boolean {
    val wellbeing = Intent("com.google.android.apps.wellbeing.action.WIND_DOWN")
    val colorCorrection = Intent("android.settings.ACCESSIBILITY_COLOR_SPACE_SETTINGS")
    return launchSafeIntent(context, wellbeing) ||
      launchSafeIntent(context, colorCorrection) ||
      launchSafeIntent(context, Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS)) ||
      launchSafeIntent(context, Intent(Settings.ACTION_DISPLAY_SETTINGS))
  }

  private fun launchSafeIntent(context: Context, intent: Intent): Boolean {
    return try {
      intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      context.startActivity(intent)
      true
    } catch (_: Exception) {
      false
    }
  }

  private fun resolveDateRangeMs(dateIso: String): Pair<Long, Long> {
    val cal = Calendar.getInstance()
    try {
      val sdf = SimpleDateFormat("yyyy-MM-dd", Locale.US)
      val parsed = sdf.parse(dateIso)
      if (parsed != null) {
        cal.time = parsed
      }
    } catch (_: Exception) {
      // Fallback to today
    }
    cal.set(Calendar.HOUR_OF_DAY, 0)
    cal.set(Calendar.MINUTE, 0)
    cal.set(Calendar.SECOND, 0)
    cal.set(Calendar.MILLISECOND, 0)
    val startMs = cal.timeInMillis
    cal.add(Calendar.DAY_OF_YEAR, 1)
    val endMs = cal.timeInMillis
    return startMs to endMs
  }
}
