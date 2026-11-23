# DISTILL — Final Production Security Audit (Phases 0–5)

**Date:** 2026-11-23  
**Scope:** Full repository (`src/`, `modules/distill-shield/`, `plugins/`, `app.config.ts`, `eas.json`) across Phases 0–5.  
**Methodology:** Manual security review (Cloudflare `security-audit`, Trail of Bits `insecure-defaults`, `sharp-edges`, `differential-review`, `supply-chain-risk-auditor`) + automated PowerShell static pattern scans + Vitest security test suites + clean Android `expo prebuild` manifest verification.

> **Toolchain Coverage Note:** `semgrep`, `java`/`gradle`, and `ANDROID_HOME` are not installed on the local Windows host PATH. Static checks were performed via regex pattern sweeps across all non-test source files, strict TypeScript (`tsc --noEmit`), Vitest unit suites (including real `node:sqlite`, PBKDF2-HMAC-SHA256, anti-bricking evaluator, and manifest plugin tests), and `npx expo prebuild --platform android --no-install --clean`. Run `semgrep --config auto` and `./gradlew assembleDebug` in CI or Android Studio before public Play Store distribution.

---

## 1. Executive Summary

| Security Domain | Status | Evidence |
|---|---|---|
| Android Manifest Hardening | **PASS** | `android:allowBackup="false"`, `android:usesCleartextTraffic="false"`, `android:exported="false"` on all 3 services, explicit `RECEIVE_BOOT_COMPLETED` permission on receiver, Android 14+ `specialUse` FGS + `PROPERTY_SPECIAL_USE_FGS_SUBTYPE`, no `QUERY_ALL_PACKAGES`. |
| Secret & Key Hygiene | **PASS** | All 5 Groq + 5 OpenRouter API keys and Strict Mode PIN hash/salt stored exclusively in `expo-secure-store` (Android Keystore / iOS Keychain). `.env.local` is strictly gitignored. Zero `console.*`, `Log.*`, `println`, or hardcoded keys in production code. |
| Strict Mode PIN Cryptography | **PASS** | RFC 2898 `PBKDF2-HMAC-SHA256`, `100,000` iterations, 16-byte random salt, 32-byte derived key. Constant-time equality (`constantTimeHexEqual` / `MessageDigest.isEqual` with strict 32-byte check). Persistent exponential lockout (`30s` → `2m` → `5m`) after 5 failures. `FLAG_SECURE` applied on native PIN unlock overlay. |
| Anti-Bricking & Accessibility Privacy | **PASS** | `ReelsBlockerAccessibilityService` never reads passwords (`isPassword`) or editable fields (`isEditable`), checks `StrictModeGuard.isSettingsOrInstallerPackage(packageName)` before inspecting any Settings node, and never blocks Wi-Fi, Bluetooth, Battery, Calls, Emergency, or unrelated app screens. Auto-releases immediately upon timer expiry. |
| Transport, AI & Parsing Boundaries | **PASS** | Zero cleartext `http://` endpoints across `src/`, `modules/`, and `plugins/` (only Android XML namespaces). Strict provider split (Groq = STT only, OpenRouter = LLM only). Prompt-injection `<USER_TRANSCRIPT>` fencing + strict Zod v4 validation (`VoicePlanSchema`, `BlockedNodesConfigSchema`). Immediate temp audio file deletion in `finally` blocks. |
| Local Database & Error Diagnostics | **PASS** | 100% parameterized SQLite queries (`?` placeholders) with WAL mode and foreign keys enabled. `GlobalErrorBoundary` redacts `Bearer` tokens, `gsk_*`/`sk-or-*` keys, and 32–64 char hex hashes before rendering recovery text. |
| Dependency Supply Chain | **PASS (Monitored)** | 41 direct / 582 transitive packages audited in Phase 0. User explicitly approved retaining transitive `minimatch` without `npm audit fix --force` to avoid Expo SDK 58 dependency tree breakage. |

---

## 2. Live Audit Findings & Remediations Applied in Phase 5

Four concrete hardening fixes were identified during the Phase 5 security review and remediated directly in code before verification:

1. **Accessibility Node Inspection Scope Tightening (`ReelsBlockerAccessibilityService.kt`):**
   - *Finding:* `onStrictModeWindowHook()` previously collected non-sensitive hints from `rootInActiveWindow` before confirming the foreground package was in `SETTINGS_OR_INSTALLER_PACKAGES`.
   - *Fix:* Exposed `StrictModeGuard.isSettingsOrInstallerPackage(packageName)` and short-circuited immediately before touching `rootInActiveWindow`. Non-Settings apps (messaging, banking, browsers) undergo zero Settings hint collection.
2. **Constant-Time Empty-Byte-Array Guard (`StrictModeGuard.kt` & `pin-crypto.ts`):**
   - *Finding:* `MessageDigest.isEqual(ByteArray(0), ByteArray(0))` returns `true`, and non-hex strings passed to `hexToBytes` could throw `NumberFormatException` (Kotlin) or silently parse to `0x00` (JS `parseInt`).
   - *Fix:* Enforced `computedBytes.size == 32 && storedBytes.size == 32` before `MessageDigest.isEqual(...)`, wrapped Kotlin `hexToBytes` in `NumberFormatException` handling returning `ByteArray(0)`, and added `/^[0-9a-f]+$/i` validation to TypeScript `hexToBytes`.
3. **Screen-Capture Protection on Native PIN Overlay (`FrictionOverlayService.kt`):**
   - *Finding:* The native `SYSTEM_ALERT_WINDOW` Strict Mode PIN overlay omitted `WindowManager.LayoutParams.FLAG_SECURE`.
   - *Fix:* Added `WindowManager.LayoutParams.FLAG_SECURE` whenever `hasPin` is true so screen recorders and screenshot tools cannot capture PIN input.
4. **Manifest Hardening (`plugins/shield-manifest.js`):**
   - *Fix:* Enforced `android:allowBackup="false"` and `android:usesCleartextTraffic="false"` directly on `<application>` during Expo prebuild (verified both via unit tests and generated `android/app/src/main/AndroidManifest.xml`).

---

## 3. Static Pattern Verification Results

Automated scan across all production files in `src/`, `modules/`, and `plugins/` (excluding `*.test.ts` and `src/test/`):

- `http://` → **0 runtime URLs** (only 3 Android XML `xmlns:` declarations).
- `console.(log|warn|error|info|debug)` → **0 matches**.
- `Log.(d|i|w|e|v|wtf)(` / `println(` → **0 matches**.
- `gsk_[A-Za-z0-9]{10,}` / `sk-or-v1-[A-Za-z0-9]{10,}` → **0 matches**.
- `eval(` / `new Function(` / `dangerouslySetInnerHTML` → **0 matches**.
- `MODE_WORLD_` / `allowBackup.*true` / `usesCleartextTraffic.*true` → **0 matches**.
- SQL template interpolation in `src/data/db/` → **0 matches** (100% `?` parameter binding).

---

## 4. Residual Risks & Operational Recommendations

1. **Android Keystore / SharedPreferences Threat Model:** `ShieldPrefsStore` stores only the PBKDF2-HMAC-SHA256 hash (`100,000` iterations) and random salt in `Context.MODE_PRIVATE` so the native `FrictionOverlayService` can verify PINs even when React Native JS is dead. On a rooted device, root can read private app files or kill any userspace service — this is an inherent Android OS boundary and is acceptable for a personal self-control tool.
2. **OEM Accessibility & Battery Killers:** Samsung, Xiaomi/MIUI, Infinix/Transsion, and Oppo/Realme aggressively stop background Accessibility services unless Battery Optimization exemption is granted. Mitigated via Step 3 of `/onboarding` (with manufacturer-specific instructions) and the live Permission Revocation Recovery Banner on `/shield`.
3. **Play Store Compliance Note:** If publishing publicly to Google Play, declare `AccessibilityService` (core user-requested digital wellbeing Reels/Shorts blocking), `FOREGROUND_SERVICE_SPECIAL_USE` (with `PROPERTY_SPECIAL_USE_FGS_SUBTYPE` already configured), and `PACKAGE_USAGE_STATS` with a short demo video showing the user-initiated onboarding disclosure screen in `src/app/onboarding.tsx`.
