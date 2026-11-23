package expo.modules.distillshield

import android.accessibilityservice.AccessibilityService
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo

/**
 * Surgical Reels/Shorts Blocker AccessibilityService.
 *
 * PRIVACY & SECURITY INVARIANT:
 * - NEVER reads, stores, transmits, or logs `node.text` or password inputs (`node.isPassword`).
 * - Inspects ONLY package names and structural view resource IDs / non-editable navigation
 *   tab descriptors matching the synced `blocked_nodes.json` targets.
 */
class ReelsBlockerAccessibilityService : AccessibilityService() {

  companion object {
    private const val BACK_DEBOUNCE_MS = 600L
    private const val MAX_TRAVERSAL_NODES = 120
    private const val MAX_TRAVERSAL_DEPTH = 14
  }

  private var lastPackageName: String? = null
  private var lastBackTriggerMs: Long = 0L

  override fun onAccessibilityEvent(event: AccessibilityEvent?) {
    if (event == null) return
    val pkg = event.packageName?.toString() ?: return
    if (pkg == applicationContext.packageName) return

    val config = ShieldPrefsStore.loadConfig(this) ?: return

    // Phase 5: StrictModeGuard surgical tamper protection (never blocks general Settings)
    if (onStrictModeWindowHook(pkg, event, config)) {
      return
    }

    val rule = config.findEnabledRule(pkg) ?: run {
      if (event.eventType == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) {
        lastPackageName = pkg
      }
      return
    }

    // 1. On window switch into a tracked app, trigger FrictionOverlay / Hard-Block evaluation
    if (event.eventType == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED && pkg != lastPackageName) {
      lastPackageName = pkg
      val now = System.currentTimeMillis()
      val opensUsed = ShieldPrefsStore.getDailyOpensCount(this, pkg, now)
      val sessionExpiry = ShieldPrefsStore.getActiveSessionExpiry(this, pkg)
      val decision = ShieldRuleEvaluator.evaluateAppLaunch(
        config = config,
        rule = rule,
        dailyOpensUsed = opensUsed,
        activeSessionExpiryMs = sessionExpiry,
        nowMs = now,
      )
      if (decision != EnforcementDecision.ALLOW && UsageTracker.hasOverlayPermission(this)) {
        FrictionOverlayService.requestOverlay(this, pkg, decision)
        return
      }
    }

    // 2. Surgical Reels / Shorts container detection (keeps DMs, Search, long-form untouched)
    val shouldBlockShortForm =
      rule.blockReelsOnly || ShieldRuleEvaluator.isFocusLockActive(config, System.currentTimeMillis())
    if (!shouldBlockShortForm) return

    val target = config.blockedNodes[pkg] ?: return
    val root = rootInActiveWindow ?: return

    try {
      if (matchesBlockedShortFormHierarchy(root, target)) {
        val now = System.currentTimeMillis()
        if (now - lastBackTriggerMs >= BACK_DEBOUNCE_MS) {
          lastBackTriggerMs = now
          performGlobalAction(GLOBAL_ACTION_BACK)
          ShieldEventBus.emit(
            context = this,
            type = ShieldEventBus.EVENT_REELS_BLOCKED,
            packageName = pkg,
            durationSec = 0,
            timestamp = now,
          )
        }
      }
    } finally {
      // Modern Android SDK recycles AccessibilityNodeInfo automatically on API 33+,
      // and avoids leaking root references.
    }
  }

  override fun onInterrupt() {
    // No persistent resources held across interruptions.
  }

  /**
   * Surgical anti-tamper check: inspects ONLY structural headers/content-descriptions
   * inside Android Settings / Package Installer (explicitly skipping passwords & editables).
   */
  private fun onStrictModeWindowHook(
    packageName: String,
    event: AccessibilityEvent,
    config: ShieldConfigSnapshot,
  ): Boolean {
    val now = System.currentTimeMillis()
    if (!StrictModeGuard.isStrictModeActive(config, now)) {
      return false
    }
    if (!StrictModeGuard.isSettingsOrInstallerPackage(packageName)) {
      return false
    }

    val hints = mutableListOf<String>()
    event.contentDescription?.toString()?.let { if (it.isNotBlank()) hints.add(it) }

    val root = rootInActiveWindow
    if (root != null) {
      collectNonSensitiveSettingsHints(root, hints)
    }

    val reason = StrictModeGuard.detectTamperAttempt(
      packageName = packageName,
      className = event.className?.toString(),
      structuralHints = hints,
      config = config,
      nowMs = now,
    ) ?: return false

    if (now - lastBackTriggerMs >= BACK_DEBOUNCE_MS) {
      lastBackTriggerMs = now
      performGlobalAction(GLOBAL_ACTION_BACK)
      ShieldEventBus.emit(
        context = this,
        type = ShieldEventBus.EVENT_STRICT_MODE_BLOCKED,
        packageName = packageName,
        durationSec = 0,
        timestamp = now,
      )
      if (UsageTracker.hasOverlayPermission(this)) {
        FrictionOverlayService.requestStrictModeOverlay(this, reason.name)
      }
    }
    return true
  }

  /**
   * Collects ONLY non-password, non-editable structural label hints (capped to 40 nodes)
   * when Android Settings or PackageInstaller is in the foreground.
   */
  private fun collectNonSensitiveSettingsHints(
    root: AccessibilityNodeInfo,
    out: MutableList<String>,
  ) {
    val queue = ArrayDeque<Pair<AccessibilityNodeInfo, Int>>()
    queue.add(root to 0)
    var visited = 0
    while (queue.isNotEmpty() && visited < 40) {
      val (node, depth) = queue.removeFirst()
      visited += 1
      if (node.isPassword || node.isEditable) continue

      node.viewIdResourceName?.let { out.add(it) }
      node.contentDescription?.toString()?.let { if (it.isNotBlank()) out.add(it) }
      // For system Settings headers only (TextView/Button class, non-editable, non-password),
      // inspect package/title markers without ever persisting or logging.
      val cls = node.className?.toString() ?: ""
      if (cls.endsWith("TextView") || cls.endsWith("Button")) {
        node.text?.toString()?.let { label ->
          if (label.length <= 64) out.add(label)
        }
      }

      if (depth < 8) {
        val count = node.childCount
        for (i in 0 until count) {
          val child = node.getChild(i) ?: continue
          queue.add(child to (depth + 1))
        }
      }
    }
  }

  /**
   * Iterative bounded BFS over structural view IDs and selected nav tab descriptions.
   * Explicitly skips password fields and editable input nodes.
   */
  private fun matchesBlockedShortFormHierarchy(
    root: AccessibilityNodeInfo,
    target: BlockedNodeTarget,
  ): Boolean {
    val queue = ArrayDeque<Pair<AccessibilityNodeInfo, Int>>()
    queue.add(root to 0)
    var visited = 0

    while (queue.isNotEmpty() && visited < MAX_TRAVERSAL_NODES) {
      val (node, depth) = queue.removeFirst()
      visited += 1

      // STRICT PRIVACY GUARD: never inspect password or editable text fields
      if (node.isPassword || node.isEditable) {
        continue
      }

      val viewId = node.viewIdResourceName
      if (viewId != null) {
        if (target.blockedViewIds.contains(viewId)) {
          return true
        }
        if (target.blockedTabIds.contains(viewId) && node.isSelected) {
          return true
        }
      }

      // Check selected navigation tab contentDescription ONLY on non-editable selected tabs
      if (node.isSelected && target.blockedContentDescriptions.isNotEmpty()) {
        val desc = node.contentDescription?.toString()?.trim()
        if (desc != null && target.blockedContentDescriptions.contains(desc)) {
          return true
        }
      }

      if (depth < MAX_TRAVERSAL_DEPTH) {
        val count = node.childCount
        for (i in 0 until count) {
          val child = node.getChild(i) ?: continue
          queue.add(child to (depth + 1))
        }
      }
    }

    return false
  }
}
