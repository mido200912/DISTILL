# DISTILL Phase 4 Security Audit Checklist (Native Android Shield Engine)

**Scope:** `modules/distill-shield/`, `plugins/with-distill-shield.ts`, `src/data/sync/native-shield-bridge.ts`, `src/data/sync/blocked-nodes-updater.ts`, `src/stores/use-shield-store.ts`.
**Audit Type:** Focused source review + automated Vitest verification (`sharp-edges` / `insecure-defaults` / Android manifest hardening). *Note: `semgrep` CLI/MCP is not installed on this host.*

---

## Trust Boundary & Controls Checklist

| Control / Boundary | Status | Source Evidence |
|---|---|---|
| **Private SharedPreferences (`MODE_PRIVATE`)** | PASS | `ShieldPrefsStore.kt` uses `getSharedPreferences("distill_shield_prefs", Context.MODE_PRIVATE)` exclusively; no world-readable storage, no secrets stored. |
| **Offline Event Queue Boundedness** | PASS | `ShieldPrefsStore.kt` caps queued events at `MAX_QUEUED_EVENTS = 250` under synchronized `lock`, preventing unbounded storage growth while JS is terminated. |
| **AccessibilityService Privacy Invariant** | PASS | `ReelsBlockerAccessibilityService.kt` explicitly skips `node.isPassword` and `node.isEditable`, never accesses `node.text`, never logs node trees, and bounds BFS traversal (`MAX_TRAVERSAL_NODES = 120`, `MAX_TRAVERSAL_DEPTH = 14`). |
| **Android 14+ Foreground Service Type** | PASS | `ShieldForegroundService.kt` passes `ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE` on API 34+ via `ServiceCompat.startForeground`; `with-distill-shield.ts` declares `FOREGROUND_SERVICE_SPECIAL_USE` and mandatory `android.app.PROPERTY_SPECIAL_USE_FGS_SUBTYPE`. |
| **Manifest Component Hardening (`android:exported`)** | PASS | `ShieldForegroundService`, `FrictionOverlayService`, and `ReelsBlockerAccessibilityService` declare `android:exported="false"`. `ReelsBlockerAccessibilityService` requires `BIND_ACCESSIBILITY_SERVICE`. `BootCompletedReceiver` requires `RECEIVE_BOOT_COMPLETED` and explicitly validates `intent.action` (`ACTION_BOOT_COMPLETED` / `ACTION_MY_PACKAGE_REPLACED`) before acting. |
| **Least-Privilege App Discovery** | PASS | `with-distill-shield.ts` uses scoped `<queries>` (`ACTION_MAIN` + `CATEGORY_LAUNCHER`) instead of overbroad `QUERY_ALL_PACKAGES`. |
| **WindowManager Overlay Lifecycle Safety** | PASS | `FrictionOverlayService.kt` wraps `addView`/`removeView` in `try/catch`, cancels `CountDownTimer` and `Handler` expiry callbacks in `safeRemoveOverlay()` and `onDestroy()`, and checks `Settings.canDrawOverlays` before attaching. |
| **Remote Config Transport & Validation** | PASS | `blocked-nodes-updater.ts` enforces HTTPS-only (`assertHttpsUrl`), `10s` `AbortController` timeout, strict Zod v4 regex validation on package names and Android resource IDs, version monotonicity, and offline fallback to `blocked-nodes.default.json`. |
| **Zero Secret Exposure in Shield Sync** | PASS | `NativeShieldSyncPayload` syncs only shield rules, schedules, boolean `hasPinConfigured`, and `blocked_nodes.json`; API keys remain exclusively in `expo-secure-store`. |

## Follow-Up Items Deferred to Phase 5
- Activate `onStrictModeWindowHook` in `ReelsBlockerAccessibilityService.kt` for Settings / App Info / Uninstall interception with salted PBKDF2/SHA-256 PIN verification.
- Run a full end-to-end codebase security audit across Phases 1–5 once `StrictModeGuard` and the Permissions Onboarding Wizard are complete.
