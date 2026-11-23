package expo.modules.distillshield

import android.content.Context
import android.content.SharedPreferences
import org.json.JSONArray
import org.json.JSONObject

/**
 * Private SharedPreferences persistence (`Context.MODE_PRIVATE`) for Shield rules,
 * per-day open counters, active session expiry timestamps, and a bounded offline
 * event queue so zero telemetry is lost while React Native JS is terminated.
 */
object ShieldPrefsStore {
  const val PREFS_NAME = "distill_shield_prefs"
  private const val KEY_CONFIG_JSON = "shield_config_json"
  private const val KEY_PENDING_EVENTS = "pending_events_json"
  private const val KEY_DAILY_OPENS_DATE = "daily_opens_date"
  private const val KEY_DAILY_OPENS_MAP = "daily_opens_map"
  private const val KEY_SESSION_EXPIRY_MAP = "session_expiry_map"
  private const val MAX_QUEUED_EVENTS = 250

  private val lock = Any()

  private fun prefs(context: Context): SharedPreferences =
    context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

  fun saveConfigJson(context: Context, serializedJson: String): Boolean {
    val parsed = ShieldRuleEvaluator.parseConfigJson(serializedJson) ?: return false
    synchronized(lock) {
      prefs(context).edit().putString(KEY_CONFIG_JSON, serializedJson).apply()
    }
    return parsed.schemaVersion >= 1
  }

  fun loadConfig(context: Context): ShieldConfigSnapshot? {
    val raw = synchronized(lock) {
      prefs(context).getString(KEY_CONFIG_JSON, null)
    } ?: return null
    return ShieldRuleEvaluator.parseConfigJson(raw)
  }

  fun enqueueEvent(context: Context, event: PendingShieldEvent) {
    synchronized(lock) {
      val p = prefs(context)
      val arr = try {
        JSONArray(p.getString(KEY_PENDING_EVENTS, "[]") ?: "[]")
      } catch (_: Exception) {
        JSONArray()
      }
      arr.put(event.toJson())

      // Keep queue strictly bounded to prevent SharedPreferences bloat
      val trimmed = if (arr.length() > MAX_QUEUED_EVENTS) {
        val next = JSONArray()
        val start = arr.length() - MAX_QUEUED_EVENTS
        for (i in start until arr.length()) {
          next.put(arr.get(i))
        }
        next
      } else {
        arr
      }
      p.edit().putString(KEY_PENDING_EVENTS, trimmed.toString()).apply()
    }
  }

  fun drainPendingEvents(context: Context): List<PendingShieldEvent> {
    synchronized(lock) {
      val p = prefs(context)
      val raw = p.getString(KEY_PENDING_EVENTS, null) ?: return emptyList()
      val events = mutableListOf<PendingShieldEvent>()
      try {
        val arr = JSONArray(raw)
        for (i in 0 until arr.length()) {
          val obj = arr.optJSONObject(i) ?: continue
          val id = obj.optString("id", "").ifBlank { continue }
          val type = obj.optString("type", "").ifBlank { continue }
          val pkg = obj.optString("packageName", "").ifBlank { continue }
          events.add(
            PendingShieldEvent(
              id = id,
              type = type,
              packageName = pkg,
              durationSec = obj.optInt("durationSec", 0).coerceAtLeast(0),
              timestamp = obj.optLong("timestamp", System.currentTimeMillis()),
            )
          )
        }
      } catch (_: Exception) {
        // Reset corrupted queue cleanly
      }
      p.edit().remove(KEY_PENDING_EVENTS).apply()
      return events
    }
  }

  fun getDailyOpensCount(context: Context, packageName: String, nowMs: Long = System.currentTimeMillis()): Int {
    synchronized(lock) {
      val p = prefs(context)
      val today = ShieldRuleEvaluator.todayIso(nowMs)
      if (p.getString(KEY_DAILY_OPENS_DATE, null) != today) {
        p.edit().putString(KEY_DAILY_OPENS_DATE, today).remove(KEY_DAILY_OPENS_MAP).apply()
        return 0
      }
      val map = try {
        JSONObject(p.getString(KEY_DAILY_OPENS_MAP, "{}") ?: "{}")
      } catch (_: Exception) {
        JSONObject()
      }
      return map.optInt(packageName, 0).coerceAtLeast(0)
    }
  }

  fun incrementDailyOpens(context: Context, packageName: String, nowMs: Long = System.currentTimeMillis()): Int {
    synchronized(lock) {
      val p = prefs(context)
      val today = ShieldRuleEvaluator.todayIso(nowMs)
      val map = if (p.getString(KEY_DAILY_OPENS_DATE, null) == today) {
        try {
          JSONObject(p.getString(KEY_DAILY_OPENS_MAP, "{}") ?: "{}")
        } catch (_: Exception) {
          JSONObject()
        }
      } else {
        JSONObject()
      }
      val next = map.optInt(packageName, 0).coerceAtLeast(0) + 1
      map.put(packageName, next)
      p.edit()
        .putString(KEY_DAILY_OPENS_DATE, today)
        .putString(KEY_DAILY_OPENS_MAP, map.toString())
        .apply()
      return next
    }
  }

  fun getActiveSessionExpiry(context: Context, packageName: String): Long {
    synchronized(lock) {
      val p = prefs(context)
      val map = try {
        JSONObject(p.getString(KEY_SESSION_EXPIRY_MAP, "{}") ?: "{}")
      } catch (_: Exception) {
        JSONObject()
      }
      return map.optLong(packageName, 0L)
    }
  }

  fun setActiveSessionExpiry(context: Context, packageName: String, expiryMs: Long) {
    synchronized(lock) {
      val p = prefs(context)
      val map = try {
        JSONObject(p.getString(KEY_SESSION_EXPIRY_MAP, "{}") ?: "{}")
      } catch (_: Exception) {
        JSONObject()
      }
      if (expiryMs <= 0L) {
        map.remove(packageName)
      } else {
        map.put(packageName, expiryMs)
      }
      p.edit().putString(KEY_SESSION_EXPIRY_MAP, map.toString()).apply()
    }
  }
}
