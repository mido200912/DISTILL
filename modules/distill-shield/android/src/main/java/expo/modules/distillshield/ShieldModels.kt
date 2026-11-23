package expo.modules.distillshield

import org.json.JSONArray
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale

data class NativeShieldRule(
  val packageName: String,
  val appLabel: String,
  val blockReelsOnly: Boolean,
  val dailyOpenLimit: Int,
  val sessionMinutesLimit: Int,
  val allowedWindowStart: String?,
  val allowedWindowEnd: String?,
  val isEnabled: Boolean,
)

data class BlockedNodeTarget(
  val appLabel: String,
  val blockedViewIds: Set<String>,
  val blockedTabIds: Set<String>,
  val blockedContentDescriptions: Set<String>,
)

data class ShieldConfigSnapshot(
  val schemaVersion: Int,
  val syncedAt: Long,
  val language: String,
  val rules: List<NativeShieldRule>,
  val strictModeEnabled: Boolean,
  val strictModeUntilTs: Long?,
  val blockDateTimeTamper: Boolean,
  val focusLockUntilTs: Long?,
  val first60Enabled: Boolean,
  val wakeTime: String,
  val first60UnlockedDate: String?,
  val allowedWindowStart: String?,
  val allowedWindowEnd: String?,
  val grayscaleInDeepWork: Boolean,
  val hasPinConfigured: Boolean,
  val blockedNodes: Map<String, BlockedNodeTarget>,
) {
  fun findEnabledRule(packageName: String): NativeShieldRule? =
    rules.firstOrNull { it.isEnabled && it.packageName == packageName }

  fun hasAnyEnabledRules(): Boolean = rules.any { it.isEnabled }
}

data class PendingShieldEvent(
  val id: String,
  val type: String,
  val packageName: String,
  val durationSec: Int,
  val timestamp: Long,
) {
  fun toJson(): JSONObject = JSONObject().apply {
    put("id", id)
    put("type", type)
    put("packageName", packageName)
    put("durationSec", durationSec)
    put("timestamp", timestamp)
  }

  fun toMap(): Map<String, Any> = mapOf(
    "id" to id,
    "type" to type,
    "packageName" to packageName,
    "durationSec" to durationSec,
    "timestamp" to timestamp.toDouble(),
  )
}

enum class EnforcementDecision {
  ALLOW,
  SHOW_FRICTION,
  HARD_BLOCK_FOCUS_LOCK,
  HARD_BLOCK_FIRST_60,
  HARD_BLOCK_OUTSIDE_WINDOW,
  HARD_BLOCK_DAILY_LIMIT,
}

object ShieldRuleEvaluator {
  private val HHMM_REGEX = Regex("^([01]\\d|2[0-3]):([0-5]\\d)$")

  fun todayIso(nowMs: Long = System.currentTimeMillis()): String {
    val sdf = SimpleDateFormat("yyyy-MM-dd", Locale.US)
    return sdf.format(Date(nowMs))
  }

  fun parseHHMMToMinutes(value: String?): Int? {
    if (value == null) return null
    val match = HHMM_REGEX.matchEntire(value.trim()) ?: return null
    val h = match.groupValues[1].toIntOrNull() ?: return null
    val m = match.groupValues[2].toIntOrNull() ?: return null
    return h * 60 + m
  }

  fun isWithinTimeWindow(
    nowMinutes: Int,
    startHHMM: String?,
    endHHMM: String?,
  ): Boolean {
    val start = parseHHMMToMinutes(startHHMM) ?: return true
    val end = parseHHMMToMinutes(endHHMM) ?: return true
    if (start == end) return true
    return if (start < end) {
      nowMinutes in start until end
    } else {
      // Cross-midnight window (e.g. 22:00 -> 01:00)
      nowMinutes >= start || nowMinutes < end
    }
  }

  fun isWithinFirst60Minutes(wakeTime: String, nowMs: Long): Boolean {
    val wakeMin = parseHHMMToMinutes(wakeTime) ?: return false
    val cal = Calendar.getInstance().apply { timeInMillis = nowMs }
    val nowMin = cal.get(Calendar.HOUR_OF_DAY) * 60 + cal.get(Calendar.MINUTE)
    val elapsed = (nowMin - wakeMin + 1440) % 1440
    return elapsed in 0 until 60
  }

  fun isFocusLockActive(config: ShieldConfigSnapshot, nowMs: Long): Boolean {
    val until = config.focusLockUntilTs ?: return false
    return until > nowMs
  }

  fun evaluateAppLaunch(
    config: ShieldConfigSnapshot,
    rule: NativeShieldRule,
    dailyOpensUsed: Int,
    activeSessionExpiryMs: Long,
    nowMs: Long = System.currentTimeMillis(),
  ): EnforcementDecision {
    if (!rule.isEnabled) return EnforcementDecision.ALLOW

    // Active Deep Work Focus Lock overrides everything
    if (isFocusLockActive(config, nowMs)) {
      return EnforcementDecision.HARD_BLOCK_FOCUS_LOCK
    }

    // First-60-Minutes Morning Shield lock
    val today = todayIso(nowMs)
    if (
      config.first60Enabled &&
      config.first60UnlockedDate != today &&
      isWithinFirst60Minutes(config.wakeTime, nowMs)
    ) {
      return EnforcementDecision.HARD_BLOCK_FIRST_60
    }

    // Allowed Scrolling Window (per-rule overrides global)
    val winStart = rule.allowedWindowStart ?: config.allowedWindowStart
    val winEnd = rule.allowedWindowEnd ?: config.allowedWindowEnd
    if (winStart != null && winEnd != null) {
      val cal = Calendar.getInstance().apply { timeInMillis = nowMs }
      val nowMin = cal.get(Calendar.HOUR_OF_DAY) * 60 + cal.get(Calendar.MINUTE)
      if (!isWithinTimeWindow(nowMin, winStart, winEnd)) {
        return EnforcementDecision.HARD_BLOCK_OUTSIDE_WINDOW
      }
    }

    // If user is currently within an approved session budget, allow uninterrupted use
    if (activeSessionExpiryMs > nowMs) {
      return EnforcementDecision.ALLOW
    }

    // If rule is Reels-only with no open cap (0 means unlimited opens for DMs/search)
    if (rule.blockReelsOnly && rule.dailyOpenLimit == 0) {
      return EnforcementDecision.ALLOW
    }

    // Daily Open Cap check
    if (rule.dailyOpenLimit > 0 && dailyOpensUsed >= rule.dailyOpenLimit) {
      return EnforcementDecision.HARD_BLOCK_DAILY_LIMIT
    }

    return EnforcementDecision.SHOW_FRICTION
  }

  fun parseConfigJson(raw: String): ShieldConfigSnapshot? {
    return try {
      val root = JSONObject(raw)
      val rulesArray = root.optJSONArray("rules") ?: JSONArray()
      val rules = mutableListOf<NativeShieldRule>()
      for (i in 0 until rulesArray.length()) {
        val obj = rulesArray.optJSONObject(i) ?: continue
        val pkg = obj.optString("package_name", "").trim()
        if (pkg.isEmpty()) continue
        rules.add(
          NativeShieldRule(
            packageName = pkg,
            appLabel = obj.optString("app_label", pkg),
            blockReelsOnly = obj.optBoolean("block_reels_only", true),
            dailyOpenLimit = obj.optInt("daily_open_limit", 5).coerceAtLeast(0),
            sessionMinutesLimit = obj.optInt("session_minutes_limit", 7).coerceAtLeast(1),
            allowedWindowStart = obj.optString("allowed_window_start", "").ifBlank { null },
            allowedWindowEnd = obj.optString("allowed_window_end", "").ifBlank { null },
            isEnabled = obj.optBoolean("is_enabled", true),
          )
        )
      }

      val targetsMap = mutableMapOf<String, BlockedNodeTarget>()
      val blockedNodesObj = root.optJSONObject("blockedNodes")
      val targetsObj = blockedNodesObj?.optJSONObject("targets")
      if (targetsObj != null) {
        val keys = targetsObj.keys()
        while (keys.hasNext()) {
          val pkg = keys.next()
          val tObj = targetsObj.optJSONObject(pkg) ?: continue
          targetsMap[pkg] = BlockedNodeTarget(
            appLabel = tObj.optString("app_label", pkg),
            blockedViewIds = jsonArrayToSet(tObj.optJSONArray("blocked_view_ids")),
            blockedTabIds = jsonArrayToSet(tObj.optJSONArray("blocked_tab_ids")),
            blockedContentDescriptions = jsonArrayToSet(tObj.optJSONArray("blocked_content_descriptions")),
          )
        }
      }

      ShieldConfigSnapshot(
        schemaVersion = root.optInt("schemaVersion", 1),
        syncedAt = root.optLong("syncedAt", System.currentTimeMillis()),
        language = root.optString("language", "en"),
        rules = rules,
        strictModeEnabled = root.optBoolean("strictModeEnabled", false),
        strictModeUntilTs = if (root.isNull("strictModeUntilTs")) null else root.optLong("strictModeUntilTs"),
        blockDateTimeTamper = root.optBoolean("blockDateTimeTamper", false),
        focusLockUntilTs = if (root.isNull("focusLockUntilTs")) null else root.optLong("focusLockUntilTs"),
        first60Enabled = root.optBoolean("first60Enabled", true),
        wakeTime = root.optString("wakeTime", "07:00"),
        first60UnlockedDate = if (root.isNull("first60UnlockedDate")) null else root.optString("first60UnlockedDate"),
        allowedWindowStart = if (root.isNull("allowedWindowStart")) null else root.optString("allowedWindowStart"),
        allowedWindowEnd = if (root.isNull("allowedWindowEnd")) null else root.optString("allowedWindowEnd"),
        grayscaleInDeepWork = root.optBoolean("grayscaleInDeepWork", false),
        hasPinConfigured = root.optBoolean("hasPinConfigured", false),
        blockedNodes = targetsMap,
      )
    } catch (_: Exception) {
      null
    }
  }

  private fun jsonArrayToSet(arr: JSONArray?): Set<String> {
    if (arr == null) return emptySet()
    val set = mutableSetOf<String>()
    for (i in 0 until arr.length()) {
      val v = arr.optString(i, "").trim()
      if (v.isNotEmpty()) set.add(v)
    }
    return set
  }
}
