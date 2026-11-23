# DISTILL — Persistent Architecture & Design Memory

> **Purpose:** Single source of truth for DISTILL's 4-layer architecture, SQLite schema, design tokens, AI schemas, native Android sync contracts, and verified Expo SDK 58 API constraints. Keep updated across all sessions and phases.
> **Note on MCP tools:** `memory` / `context7` / `sequential-thinking` / `semgrep` MCP servers were not mounted in this session; this file serves as the persistent repository-backed knowledge graph alongside live npm/web SDK verification.

---

## 1. System Overview & 4-Layer Architecture

**Application:** DISTILL — Minimalist productivity & digital wellbeing mobile app (Android-first native enforcement, cross-platform RN UI).

### Layer 1: Presentation & State (React Native + TypeScript)
- **Runtime:** Expo SDK 58 (`expo@58.0.26`), New Architecture (Fabric + TurboModules), Expo Prebuild / Development Build (`expo-dev-client`). **Never target Expo Go** (requires custom Kotlin Native Modules & Nitro C++ MMKV).
- **Navigation:** Expo Router (`src/app/` routes-only; feature UI in `src/features/`).
- **Animation & Feedback:** `react-native-reanimated`, `react-native-gesture-handler`, `expo-haptics`, `expo-blur`.
- **Feature Modules:** `src/features/{planner,shield,voice,analytics,onboarding}`
- **State Stores (Zustand v5):**
  - `useThemeStore` — dark/light/system mode, language (`en` | `ar` | `system`), RTL direction, active `DISTILL_COLORS` palette.
  - `useTaskStore` — 1+2 Rule enforcement (max 1 `highlight`, max 2 `secondary`, unlimited `backlog`), CRUD synced to SQLite.
  - `useTimelineStore` — 3-Block Timeline (`deep` | `shallow` | `buffer`), wake/sleep schedule, live 20% Buffer Engine calculations, First-60-Minutes Shield state.
  - `useShieldStore` — tracked app rules (`shield_rules`), strict mode state, allowed scrolling window, usage metrics, immediate sync to Android `SharedPreferences` via Native Bridge.
  - `useVoicePlanStore` — audio capture state, editable transcript, Zod-validated AI plan draft, voice session history persisted to SQLite.

### Layer 2: Local-First Data & Native Sync
- **Relational DB (`expo-sqlite` 58.x):** Synchronous JSI `openDatabaseSync('distill.db')` with `PRAGMA journal_mode = WAL;` and `PRAGMA foreign_keys = ON;`. Versioned migrations via `PRAGMA user_version`. Zero hardcoded dummy data; clean empty states + guided onboarding.
- **Fast KV Store (`react-native-mmkv` v4.3.x + `react-native-nitro-modules`):** Uses v4 functional API `createMMKV({ id: 'distill-kv' })` and `.remove()` (NOT legacy `new MMKV()` / `.delete()`). Stores UI prefs, wake/sleep schedule, onboarding status, and cached Remote Config `blocked_nodes.json`.
- **Encrypted Secrets (`expo-secure-store`):** Stores Groq API key, OpenRouter API key, and Strict Mode PIN hash (PBKDF2/SHA-256 salted hash — never plaintext).
- **Critical Native State Bridge (`SharedPreferences`):**
  - Android background services (`ShieldForegroundService`, `FrictionOverlayService`, `ReelsBlockerAccessibilityService`, `StrictModeGuard`, `BootCompletedReceiver`) run independently of the React Native JS runtime.
  - SharedPreferences file name: `distill_shield_prefs` (`Context.MODE_PRIVATE`).
  - Sync payload serialized as versioned JSON whenever any shield rule, wake/sleep First-60-Min lock, Focus Lock window, Strict Mode toggle, PIN hash, or `blocked_nodes.json` changes.
  - In Phase 1, a strictly typed `NativeShieldBridge` adapter (`src/data/sync/native-shield-bridge.ts`) queues/persists the exact sync snapshot in MMKV and invokes the Kotlin Expo Module when available (graceful no-op on web/iOS/pre-Phase-4 builds).

### Layer 3: Multilingual Voice-to-Plan AI Pipeline
- **Audio Capture:** `expo-audio` (`58.0.x`, official SDK 58 successor to deprecated `expo-av`) configured for `16kHz Mono M4A` (AAC, 32kbps) for minimal payload size and fast Whisper ingestion.
- **Speech-to-Text (STT):** Groq Audio Transcriptions API — `whisper-large-v3-turbo` with automatic fallback to `whisper-large-v3`. Auto language detection covering MSA Arabic, Egyptian Arabic dialect, English, and bilingual code-switching.
- **Planner LLM:** Modular `AIProvider` abstraction (`GroqProvider`, `OpenRouterProvider`) with configurable API keys and model fallback. System prompt injects local time, existing day's tasks/blocks, remaining 20% buffer capacity, and detected language.
- **Validation Guard:** Strict Zod v4 (`zod@4.6.x`) schema validation on LLM JSON output + 1 automatic repair/retry pass if malformed JSON or schema violation occurs.

### Layer 4: Native Android Shield Engine (Kotlin + Expo Config Plugin)
- `ShieldForegroundService` + `BootCompletedReceiver`: Minimal persistent notification; survives app kill and device reboot.
- `UsageTrackerModule`: `UsageStatsManager` queries for accurate daily screen time & launch counts per package.
- `FrictionOverlayService` (`SYSTEM_ALERT_WINDOW`): Opaque `#000000` 10-second breathing countdown overlay ("What is your exact intention?"), enforces daily open limits & per-session budgets, auto-minimizes on expiry.
- `ReelsBlockerAccessibilityService` (`AccessibilityService`): Matches active `AccessibilityNodeInfo` against updatable `blocked_nodes.json` (bundled fallback + MMKV-cached Remote Config) and executes `GLOBAL_ACTION_BACK` exclusively on Reels/Shorts views in Instagram, YouTube, and Facebook.
- `StrictModeGuard`: Intercepts Android Settings / App Info / Uninstall / Accessibility toggle screens during active Focus Lock or Strict Mode.
- **Bidirectional Event Bus:** Emits `ON_REELS_BLOCKED`, `ON_SESSION_EXPIRED`, `ON_FRICTION_PASSED`, `ON_FRICTION_CANCELLED` to JS for `usage_events` persistence.

---

## 2. Core SQLite Schema (v1)

```sql
CREATE TABLE IF NOT EXISTS tasks (
  id TEXT PRIMARY KEY NOT NULL,
  title TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('highlight', 'secondary', 'backlog')),
  block_type TEXT NOT NULL CHECK (block_type IN ('deep', 'shallow')),
  estimated_minutes INTEGER NOT NULL DEFAULT 30 CHECK (estimated_minutes > 0),
  start_time TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'done')),
  date_iso TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS time_blocks (
  id TEXT PRIMARY KEY NOT NULL,
  date_iso TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('deep', 'shallow', 'buffer')),
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL,
  linked_task_id TEXT,
  FOREIGN KEY (linked_task_id) REFERENCES tasks(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS shield_rules (
  package_name TEXT PRIMARY KEY NOT NULL,
  app_label TEXT NOT NULL,
  block_reels_only INTEGER NOT NULL DEFAULT 1 CHECK (block_reels_only IN (0, 1)),
  daily_open_limit INTEGER NOT NULL DEFAULT 5 CHECK (daily_open_limit >= 0),
  session_minutes_limit INTEGER NOT NULL DEFAULT 7 CHECK (session_minutes_limit >= 1),
  allowed_window_start TEXT,
  allowed_window_end TEXT,
  is_enabled INTEGER NOT NULL DEFAULT 1 CHECK (is_enabled IN (0, 1))
);

CREATE TABLE IF NOT EXISTS usage_events (
  id TEXT PRIMARY KEY NOT NULL,
  package_name TEXT NOT NULL,
  event_type TEXT NOT NULL CHECK (event_type IN ('open', 'friction_cancel', 'reels_blocked', 'session_expired')),
  duration_sec INTEGER NOT NULL DEFAULT 0 CHECK (duration_sec >= 0),
  timestamp INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS voice_sessions (
  id TEXT PRIMARY KEY NOT NULL,
  detected_language TEXT NOT NULL CHECK (detected_language IN ('ar', 'en', 'mixed')),
  raw_transcript TEXT NOT NULL,
  cleaned_transcript TEXT NOT NULL,
  generated_plan_json TEXT NOT NULL,
  applied INTEGER NOT NULL DEFAULT 0 CHECK (applied IN (0, 1)),
  created_at INTEGER NOT NULL
);
```

Indexes:
- `idx_tasks_date_role ON tasks(date_iso, role)`
- `idx_time_blocks_date ON time_blocks(date_iso, start_time)`
- `idx_usage_events_ts ON usage_events(timestamp DESC)`
- `idx_usage_events_pkg_ts ON usage_events(package_name, timestamp DESC)`
- `idx_voice_sessions_created ON voice_sessions(created_at DESC)`

---

## 3. DISTILL Brand Tokens (`DISTILL_COLORS` in `src/theme/tokens.ts`)

### Dark Mode (Default)
- `bg.primary`: `#0A0A0A`
- `bg.surface`: `#141414`
- `bg.elevated`: `#1C1C1E`
- `bg.glass`: `rgba(20, 20, 20, 0.78)`
- `border.subtle`: `#262626`
- `border.strong`: `#3F3F46`
- `text.primary`: `#FFFFFF`
- `text.secondary`: `#A1A1AA`
- `text.muted`: `#71717A`
- `accent.focus`: `#C41E3A`
- `accent.focusPressed`: `#9F1239`
- `accent.focusSoft`: `rgba(196, 30, 58, 0.14)`
- `accent.ai`: `#A855F7`
- `accent.aiPressed`: `#9333EA`
- `accent.aiSoft`: `rgba(168, 85, 247, 0.14)`
- `status.success`: `#22C55E`
- `status.warning`: `#F59E0B`
- `status.danger`: `#EF4444`
- `overlay.friction`: `#000000`

### Light Mode
- `bg.primary`: `#FFFFFF`
- `bg.surface`: `#F5F5F7`
- `bg.elevated`: `#EAEAEF`
- `bg.glass`: `rgba(255, 255, 255, 0.82)`
- `border.subtle`: `#E4E4E7`
- `border.strong`: `#D4D4D8`
- `text.primary`: `#0A0A0A`
- `text.secondary`: `#52525B`
- `text.muted`: `#71717A`
- `accent.focus`: `#B91C32`
- `accent.focusPressed`: `#9F1239`
- `accent.focusSoft`: `rgba(185, 28, 50, 0.10)`
- `accent.ai`: `#9333EA`
- `accent.aiPressed`: `#7E22CE`
- `accent.aiSoft`: `rgba(147, 51, 234, 0.10)`
- `status.success`: `#16A34A`
- `status.warning`: `#D97706`
- `status.danger`: `#DC2626`
- `overlay.friction`: `#000000`

### Design Discipline
- Strictly reserve `accent.focus` for Focus / Highlight / Lock / Strict Mode states and `accent.ai` for Voice / AI states. Zero decorative gradients.
- Typography: `Inter` (Latin) + `Cairo` (Arabic), loaded statically via `expo-font`.
- Full RTL/LTR mirroring via `I18nManager` + script-aware directional text helpers (`getTextDirection(text)`).

---

## 4. Verified SDK & Package Versions (as of Phase 0)
- `expo`: `58.0.26`
- `expo-sqlite`: `58.0.18`
- `expo-audio`: `58.0.12` (replaces deprecated `expo-av` on SDK 58)
- `react-native-mmkv`: `4.3.2` (+ `react-native-nitro-modules`)
- `zustand`: `5.1.0`
- `zod`: `4.6.7`

---

## 5. Voice-to-Plan JSON Schema Contract
```json
{
  "detected_language": "ar | en | mixed",
  "cleaned_transcript": "string",
  "daily_highlight": {
    "title": "string",
    "estimated_minutes": 90,
    "block_type": "deep_work",
    "suggested_start_time": "HH:mm"
  },
  "secondary_tasks": [
    {
      "title": "string",
      "estimated_minutes": 45,
      "block_type": "deep_work | shallow_work",
      "suggested_start_time": "HH:mm"
    }
  ],
  "backlog": [
    { "title": "string", "estimated_minutes": 30, "priority": "medium | low" }
  ],
  "recommended_lock_window": {
    "start": "HH:mm",
    "end": "HH:mm",
    "reason": "string"
  }
}
```
Note on mapping between AI JSON and SQLite `tasks.block_type`:
- `'deep_work'` -> `'deep'`
- `'shallow_work'` -> `'shallow'`
- Max 2 `secondary_tasks` enforced both by Zod schema (`.max(2)`) and `useTaskStore`.

---

## 6. Phase 2 UI & Animation Decisions (Implemented)
- **Motion Discipline (`expo-animation` + `emil-design-eng`):**
  - Reanimated 4.7.1 shared values use React Compiler-safe `.get()` / `.set()` everywhere.
  - Press feedback uses `PressableScale` (`scale(0.97)` over `120ms` with `Easing.bezier(0.23, 1, 0.32, 1)`, respecting `useReducedMotion()`). Full-width list rows highlight background instead of scaling.
  - Tab switching uses `animation: 'none'` (tabs are peers, not hierarchy).
  - Frosted-Glass Bottom Sheet (`TaskEditorSheet`) uses static `BlurView` (`intensity={42}`, `tint={mode}`) layered with `colors.bg.glass` and animates container opacity + spring `translateY` (never `BlurView` intensity, never `scale(0)`).
  - Backlog Drawer animates chevron rotation on UI thread + `LinearTransition` / `FadeIn` / `FadeOut` with `ReduceMotion.System`.
- **1+2 Dashboard & 3-Block Timeline (`src/app/(tabs)/index.tsx` + `src/features/planner/`):**
  - `buildDailyTimelineSummary()` combines persisted `time_blocks` with unlinked active (`highlight` + `secondary`) tasks without double-counting linked tasks and excluding `backlog`/`buffer` blocks from work totals.
  - Inline Wake/Sleep editor (`HH:mm`) updates `useTimelineStore` and triggers immediate `useShieldStore.syncToNative()`.
  - Global `FloatingVoiceButton` (`accent.ai`) mounted in `src/app/(tabs)/_layout.tsx` with RTL-aware corner placement, routing to `/voice`.
- **OLED Focus Timer (`src/app/focus.tsx`):**
  - Strictly OLED `#0A0A0A` canvas regardless of light/dark preference to eliminate visual distraction.
  - Animated SVG progress ring via `Animated.createAnimatedComponent(Circle)` + `useAnimatedProps`.
  - Pure state machine in `src/features/planner/planner-logic.ts` supporting Pomodoro (`25/5`, `50/10`) and Stopwatch modes, tabular numerals (`fontVariant: ['tabular-nums']`), `expo-haptics`, Focus Shield lock sync, and SQLite task/time-block persistence on completion.

---

## 7. Phase 3 Multilingual Voice-to-Plan AI Engine (Implemented)
- **Audio Capture (`src/features/voice/audio-recorder.ts`):**
  - Verified SDK 58 `expo-audio@~58.0.12` profile: `16kHz`, `1` channel (Mono), `.m4a` AAC `32kbps`, `isMeteringEnabled: true`, Android `voice_recognition` source, `MAX_RECORDING_SECONDS = 180`.
  - Immediate temporary file deletion via SDK 58 `expo-file-system` `File` class (`deleteTemporaryAudioFile`) inside `finally` blocks on transcription success, failure, cancel, and screen unmount.
- **Groq Whisper STT (`src/features/voice/groq-stt.ts`):**
  - HTTPS-only (`assertHttpsUrl`), `whisper-large-v3-turbo` with automatic fallback to `whisper-large-v3` on transient failures (`429`, `5xx`, `TIMEOUT`, network), auto language detection + script-aware `detectLanguageFromTranscript` (`ar` | `en` | `mixed`), `30s` `AbortController` timeout.
- **Planner LLM Gateway (`src/features/voice/planner-gateway.ts`):**
  - Modular `Groq` (`llama-3.3-70b-versatile`) + `OpenRouter` (`openai/gpt-4o-mini`, configurable) gateway with automatic secondary-provider fallback when both keys exist in `expo-secure-store`.
  - Injects local time (`HH:mm`), `date_iso`, wake/sleep window, existing tasks/blocks, and exact remaining capacity before the 20% Buffer ceiling.
  - Prompt-injection boundary wraps spoken text in `<USER_TRANSCRIPT>...</USER_TRANSCRIPT>` with tag-stripping sanitization.
  - Strict `VoicePlanSchema` (Zod v4) validation with **1 automatic repair retry** returning exact Zod issue paths before failing gracefully.
- **Voice Studio & AI Settings (`src/app/voice.tsx`, `src/features/voice/components/*`):**
  - Reanimated `WaveformVisualizer` (`scaleY` on UI thread), `Type Instead` offline/quiet fallback, editable RTL/LTR transcript card, Frosted-Glass `PlanPreviewSheet` with inline edits & projected 20% Buffer check, and masked `AISettingsSheet` storing keys strictly in `expo-secure-store` (zero plaintext readback or MMKV/SQLite persistence).

---

## 8. Phase 3.5 Strict AI Provider Split & 5-Key Rotation Pool Engine (Implemented)
- **Strict Provider Separation:**
  - **Groq (`groq-stt.ts`) = STT ONLY:** Exclusively hits `https://api.groq.com/openai/v1/audio/transcriptions` (`whisper-large-v3-turbo` with `whisper-large-v3` fallback on transient model 5xx). Removed from LLM planning.
  - **OpenRouter (`planner-gateway.ts`) = LLM ONLY:** Exclusively hits `https://openrouter.ai/api/v1/chat/completions` (`HTTP-Referer: https://distill.app`, `X-Title: DISTILL`) for both transcript cleanup/rewriting (`cleaned_transcript`) and structured 1+2 plan creation (`VoicePlanSchema` + 1 automatic Zod repair retry) across configurable primary + fallback OpenRouter models (`openai/gpt-4o-mini` -> `google/gemini-2.0-flash-001`, `meta-llama/llama-3.3-70b-instruct`).
- **5-Slot SecureStore Key Pools (`src/data/storage/secure-store.ts`):**
  - Individual Keystore/Keychain entries: `distill_groq_key_0..4` and `distill_openrouter_key_0..4` (avoiding Android Keystore single-entry size limits).
  - Automatic one-time migration of legacy Phase 3 single keys into slot `0`.
  - UI consumes only `getMaskedKeySummaries()` (`••••1234` + `configured` boolean — never raw keys).
- **Deterministic Rotation & Health Engine (`src/features/voice/key-pool.ts`):**
  - Non-secret per-slot metadata persisted in MMKV (`ai.pool_health.groq`, `ai.pool_health.openrouter`): `activeIndex`, `status` (`healthy | rate_limited | exhausted | invalid | empty`), `cooldownUntil`, `lastErrorCode`, `lastUsedAt`.
  - Automatic same-request failover: `429` (`Retry-After` or `60s`), `402`/credit exhaustion (`24h`), `401`/`403` (`invalid` until updated), `5xx`/timeout (advance & retry bounded to configured count).
  - Fail-fast without burning keys on `400` bad payloads, offline/network errors, `EMPTY_TRANSCRIPT`, or `INVALID_PLAN_JSON`.
  - Throws `AllKeysExhaustedError(provider, nextRetryAt)` with zero key fragments when all slots are unavailable; `resetPoolHealth(provider)` clears cooldowns/exhausted states manually.
- **2-Tab 5-Slot AI Settings UI (`ai-settings-sheet.tsx`) & Voice Pool Badge (`voice.tsx`):**
  - Segmented tabs (`Groq · Voice to Text` / `OpenRouter · AI Plan`), 5 masked slots per tab with live status dots/pills, OpenRouter model chain inputs, Reset Pool Status action, and live `Groq X/5 · OpenRouter Y/5` badge on `/voice`.

---

## 9. Phase 4 Native Android Shield Engine & Config Plugin (Implemented)
- **Local Kotlin Expo Module (`modules/distill-shield/`):**
  - `DistillShieldModule.kt` (SDK 58 `expo-module-gradle-plugin`): exposes `syncShieldConfig`, `drainPendingEvents`, `getDailyUsageStats`, `getInstalledLaunchableApps`, `getPermissionStatus`, `startShieldService`/`stopShieldService`, settings launchers, and live `onShieldEvent` emitter.
  - `ShieldPrefsStore.kt`: `MODE_PRIVATE` `distill_shield_prefs` storing synced rules, daily open counters, active session expiry timestamps, and a 250-event capped offline event queue drained + deduplicated (`INSERT OR IGNORE`) into SQLite `usage_events` on app boot/resume.
  - `ReelsBlockerAccessibilityService.kt`: surgical Reels/Shorts blocker matching `blocked_nodes.json` with 600ms debounce, zero `node.text`/`node.isPassword` access, bounded BFS, and Phase 5 `onStrictModeWindowHook` extension point.
  - `FrictionOverlayService.kt`: pure `#000000` OLED `TYPE_APPLICATION_OVERLAY` 10-second breathing ring (`CountdownRingView`, EN/AR localized), Close App / Continue for X min actions, auto-minimize on session expiry, and non-bypassable hard-block screen for Focus Lock / First-60 / Outside Window / Daily Cap.
  - `ShieldForegroundService.kt` + `BootCompletedReceiver.kt`: Android 14+ `specialUse` FGS + boot/update restart with explicit `intent.action` validation.
  - `UsageTracker.kt`: `UsageStatsManager.queryEvents` screen time + open counts + `PackageManager` launchable apps + permission/grayscale settings openers.
- **Expo Config Plugin (`plugins/with-distill-shield.js` + `plugins/shield-manifest.js`):** Wired in `app.config.ts`; idempotently injects permissions, scoped `<queries>` (no `QUERY_ALL_PACKAGES`), `exported="false"` services, `PROPERTY_SPECIAL_USE_FGS_SUBTYPE`, `BootCompletedReceiver`, and generates `res/xml/distill_accessibility_config.xml`.
- **Remote Config (`src/data/sync/blocked-nodes-updater.ts`):** HTTPS-only + Zod-validated `blocked_nodes.json` updater with MMKV cache & offline bundled fallback.
- **Shield & Analytics UI (`src/app/(tabs)/shield.tsx`, `src/app/(tabs)/analytics.tsx`):** Live Android permission pills, zero-dummy-data App Rule cards + frosted `RuleEditorSheet`, Grayscale helper, and live SQLite + `UsageTracker` telemetry.

---

## 10. Phase 5 Strict Mode Guard, Onboarding Wizard, Resilience & Final Security Audit (Implemented — All Phases Complete)
- **Surgical Strict Mode Guard (`StrictModeGuard.kt` + `src/features/shield/strict-mode-evaluator.ts`):**
  - Enforces strict anti-bricking invariant: active ONLY while `strictModeUntilTs` or `focusLockUntilTs` is unexpired, checks `isSettingsOrInstallerPackage(packageName)` before inspecting any Settings node, and blocks ONLY DISTILL-targeted App Info/Uninstall, Accessibility revoke, Overlay/Usage revoke, and optional Date & Time override. General Settings (Wi-Fi, Bluetooth, Battery, Emergency/Calls, unrelated app uninstalls) are never blocked.
  - Emits `ON_STRICT_MODE_BLOCKED`, performs `GLOBAL_ACTION_BACK`, and launches `#000000` Strict Mode Lock Overlay (`FrictionOverlayService.kt` with `FLAG_SECURE` whenever PIN keypad is shown).
- **PBKDF2-HMAC-SHA256 PIN & Persistent Brute-Force Lockout (`pin-crypto.ts` + `StrictModeGuard.kt`):**
  - 4–6 digit PIN derived via RFC 2898 `PBKDF2-HMAC-SHA256` (`100,000` iterations, 16-byte random salt, 32-byte key). Plaintext PIN is never persisted.
  - Stored in `expo-secure-store` (`distill_strict_pin_hash`, `distill_strict_pin_salt`) and synced as hash+salt only to `ShieldPrefsStore` (`MODE_PRIVATE`).
  - Constant-time comparison (`constantTimeHexEqual` / `MessageDigest.isEqual` with 32-byte length guard) + persistent exponential backoff after 5 failures (`30s` -> `2m` -> `5m`).
- **Guided 4-Step Permissions Onboarding Wizard (`src/app/onboarding.tsx` + `src/features/onboarding/onboarding-state.ts`):**
  - Auto-routes first launch when `!isOnboardingCompleted()`; re-openable from Shield tab ("Setup Wizard").
  - Covers Welcome + EN/AR toggle, Wake/Sleep rhythm, live `AppState`-refreshed Android Permissions checklist (Usage Access, Overlay, Accessibility with transparent privacy statement, Battery Optimization + expandable Samsung/Xiaomi/Infinix/Oppo tips, Android 13+ `POST_NOTIFICATIONS`, and "Finish later"), plus starter Shield rules & optional AI Settings shortcut.
- **Resilience & Manifest Hardening:**
  - Root `GlobalErrorBoundary` (`src/components/error-boundary.tsx` + `src/utils/sanitize-diagnostics.ts`) redacts API keys, Bearer tokens, and 32–64 char hex hashes before display.
  - Offline Voice Drafts (`src/features/voice/offline-drafts.ts`) persist unsent voice/typed text in MMKV when network/keys are unavailable.
  - Permission Revocation Recovery Banner on `src/app/(tabs)/shield.tsx`.
  - Manifest hardened with `android:allowBackup="false"` and `android:usesCleartextTraffic="false"` in `plugins/shield-manifest.js`.
  - Full security audit documented in `docs/FINAL_SECURITY_AUDIT.md`.





