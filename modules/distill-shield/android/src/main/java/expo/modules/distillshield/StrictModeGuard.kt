package expo.modules.distillshield

import android.content.Context
import java.security.MessageDigest
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.PBEKeySpec

enum class TamperReason {
  APP_INFO_OR_UNINSTALL,
  ACCESSIBILITY_REVOKE,
  PERMISSION_REVOKE,
  DATE_TIME_TAMPER,
}

data class PinVerificationResult(
  val ok: Boolean,
  val lockedUntilMs: Long?,
  val failedAttempts: Int,
)

/**
 * Surgical anti-tamper guard & PBKDF2-HMAC-SHA256 PIN verifier.
 *
 * ANTI-BRICKING INVARIANT:
 * - Active ONLY while a Strict Mode timer or Focus Lock is unexpired.
 * - NEVER blocks general Settings (Wi-Fi, Bluetooth, Battery, Calls, Emergency).
 * - Blocks ONLY screens explicitly targeting DISTILL (`com.distill.app` / "DISTILL")
 *   for uninstall, force stop, Accessibility toggle, Overlay/Usage revoke,
 *   or (when opted in) manual Date & Time clock changes.
 */
object StrictModeGuard {
  const val PBKDF2_ITERATIONS = 100_000
  const val PBKDF2_KEY_BITS = 256
  private const val MAX_FREE_ATTEMPTS = 5

  private val SETTINGS_OR_INSTALLER_PACKAGES = setOf(
    "com.android.settings",
    "com.google.android.packageinstaller",
    "com.android.packageinstaller",
    "com.samsung.android.packageinstaller",
    "com.miui.securitycenter",
  )

  private val DISTILL_IDENTIFIERS = listOf(
    "com.distill.app",
    "distill",
    "reelsblockeraccessibilityservice",
  )

  private val DATE_TIME_CLASS_HINTS = listOf(
    "datetimesettings",
    "dateandtime",
    "zonepicker",
  )

  private val ACCESSIBILITY_HINTS = listOf(
    "accessibility",
    "إمكانية الوصول",
  )

  private val PERMISSION_REVOKE_HINTS = listOf(
    "usage",
    "overlay",
    "draw over",
    "appear on top",
    "display over",
    "الظهور فوق",
    "إحصاءات الاستخدام",
  )

  private val APP_INFO_OR_UNINSTALL_HINTS = listOf(
    "uninstall",
    "force stop",
    "app info",
    "installedappdetails",
    "uninstalleractivity",
    "إلغاء التثبيت",
    "إيقاف إجباري",
    "معلومات التطبيق",
  )

  fun isSettingsOrInstallerPackage(packageName: String): Boolean =
    SETTINGS_OR_INSTALLER_PACKAGES.contains(packageName)

  fun isStrictModeActive(
    config: ShieldConfigSnapshot,
    nowMs: Long = System.currentTimeMillis(),
  ): Boolean {
    if (ShieldRuleEvaluator.isFocusLockActive(config, nowMs)) {
      return true
    }
    if (!config.strictModeEnabled) {
      return false
    }
    val until = config.strictModeUntilTs
    return until == null || until > nowMs
  }

  fun remainingLockMs(
    config: ShieldConfigSnapshot,
    nowMs: Long = System.currentTimeMillis(),
  ): Long {
    val strictLeft = if (config.strictModeEnabled && config.strictModeUntilTs != null) {
      (config.strictModeUntilTs - nowMs).coerceAtLeast(0L)
    } else {
      0L
    }
    val focusLeft = if (config.focusLockUntilTs != null) {
      (config.focusLockUntilTs - nowMs).coerceAtLeast(0L)
    } else {
      0L
    }
    return maxOf(strictLeft, focusLeft)
  }

  /**
   * Evaluates whether the foreground Settings/Installer window is a targeted
   * DISTILL bypass attempt. General settings screens always return `null`.
   */
  fun detectTamperAttempt(
    packageName: String,
    className: String?,
    structuralHints: List<String>,
    config: ShieldConfigSnapshot,
    nowMs: Long = System.currentTimeMillis(),
  ): TamperReason? {
    if (!isStrictModeActive(config, nowMs)) return null
    if (!SETTINGS_OR_INSTALLER_PACKAGES.contains(packageName)) return null

    val normalizedClass = (className ?: "").lowercase()
    val joinedHints = structuralHints.joinToString(" ").lowercase()
    val combined = "$normalizedClass $joinedHints"

    // Optional clock-forward bypass guard
    if (config.blockDateTimeTamper && DATE_TIME_CLASS_HINTS.any { combined.contains(it) }) {
      return TamperReason.DATE_TIME_TAMPER
    }

    // All remaining checks MUST explicitly reference DISTILL to prevent bricking Settings
    val targetsDistill = DISTILL_IDENTIFIERS.any { combined.contains(it) }
    if (!targetsDistill) {
      return null
    }

    if (ACCESSIBILITY_HINTS.any { combined.contains(it) }) {
      return TamperReason.ACCESSIBILITY_REVOKE
    }
    if (PERMISSION_REVOKE_HINTS.any { combined.contains(it) }) {
      return TamperReason.PERMISSION_REVOKE
    }
    if (
      packageName.contains("packageinstaller") ||
      APP_INFO_OR_UNINSTALL_HINTS.any { combined.contains(it) }
    ) {
      return TamperReason.APP_INFO_OR_UNINSTALL
    }

    return null
  }

  fun computeCooldownDurationMs(failedAttempts: Int): Long = when {
    failedAttempts < MAX_FREE_ATTEMPTS -> 0L
    failedAttempts == MAX_FREE_ATTEMPTS -> 30_000L       // 30s
    failedAttempts == MAX_FREE_ATTEMPTS + 1 -> 120_000L  // 2m
    else -> 300_000L                                     // 5m
  }

  fun derivePbkdf2Sha256Hex(pin: String, saltHex: String): String {
    val saltBytes = hexToBytes(saltHex)
    val spec = PBEKeySpec(pin.toCharArray(), saltBytes, PBKDF2_ITERATIONS, PBKDF2_KEY_BITS)
    return try {
      val factory = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256")
      val derived = factory.generateSecret(spec).encoded
      bytesToHex(derived)
    } finally {
      spec.clearPassword()
    }
  }

  fun verifyPinConstantTime(
    context: Context,
    candidatePin: String,
    nowMs: Long = System.currentTimeMillis(),
  ): PinVerificationResult {
    val (failedAttempts, lockedUntilMs) = ShieldPrefsStore.getPinLockoutState(context)
    if (lockedUntilMs != null && lockedUntilMs > nowMs) {
      return PinVerificationResult(
        ok = false,
        lockedUntilMs = lockedUntilMs,
        failedAttempts = failedAttempts,
      )
    }

    val pair = ShieldPrefsStore.getPinHashAndSalt(context)
      ?: return PinVerificationResult(ok = false, lockedUntilMs = null, failedAttempts = failedAttempts)
    val (storedHashHex, saltHex) = pair

    val computedHex = derivePbkdf2Sha256Hex(candidatePin.trim(), saltHex)
    val computedBytes = hexToBytes(computedHex)
    val storedBytes = hexToBytes(storedHashHex)
    val matched = computedBytes.size == 32 &&
      storedBytes.size == 32 &&
      MessageDigest.isEqual(computedBytes, storedBytes)

    if (matched) {
      ShieldPrefsStore.resetPinFailures(context)
      return PinVerificationResult(ok = true, lockedUntilMs = null, failedAttempts = 0)
    }

    val nextFailures = failedAttempts + 1
    val cooldownMs = computeCooldownDurationMs(nextFailures)
    val nextLockUntil = if (cooldownMs > 0L) nowMs + cooldownMs else null
    ShieldPrefsStore.recordPinFailure(context, nextFailures, nextLockUntil)

    return PinVerificationResult(
      ok = false,
      lockedUntilMs = nextLockUntil,
      failedAttempts = nextFailures,
    )
  }

  private fun hexToBytes(hex: String): ByteArray {
    val clean = hex.trim()
    if (clean.isEmpty() || clean.length % 2 != 0) return ByteArray(0)
    val result = ByteArray(clean.length / 2)
    return try {
      for (i in result.indices) {
        val idx = i * 2
        result[i] = clean.substring(idx, idx + 2).toInt(16).toByte()
      }
      result
    } catch (_: NumberFormatException) {
      ByteArray(0)
    }
  }

  private fun bytesToHex(bytes: ByteArray): String =
    bytes.joinToString("") { "%02x".format(it) }
}
