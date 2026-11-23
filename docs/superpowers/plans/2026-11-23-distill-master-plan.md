# DISTILL Master Implementation Plan (Phases 0–5)

> **For agentic workers:** Execute phase-by-phase. Verify each phase with typecheck, unit tests, and security/audit checks before advancing.

**Goal:** Build DISTILL, a production-grade minimalist mobile productivity & digital wellbeing app combining Energy-Based Time Management (1+2 Rule + 3-Block Timeline + 20% Buffer Engine), a Native Android Multi-Layer Anti-Scrolling & Surgical Reels/Shorts Blocker, and a Multilingual Voice-to-Plan AI Engine.

**Architecture:** Strict 4-layer separation: (1) Expo SDK 58 + Expo Router + Reanimated + modular Zustand presentation/state layer; (2) Local-first SQLite (WAL) + MMKV v4 + SecureStore + Android `SharedPreferences` Native Sync Bridge; (3) `expo-audio` 16kHz Mono M4A + Groq Whisper STT + Groq/OpenRouter Zod-validated LLM planner; (4) Kotlin Expo Module (`UsageTrackerModule`, `FrictionOverlayService`, `ReelsBlockerAccessibilityService`, `StrictModeGuard`, `BootCompletedReceiver`) + Expo Config Plugin.

**Tech Stack:** Expo SDK 58 (`expo-dev-client`, `expo-router`, `expo-sqlite`, `expo-secure-store`, `expo-audio`, `expo-haptics`, `expo-blur`, `expo-localization`, `expo-font`), TypeScript (strict), `react-native-reanimated`, `react-native-mmkv` v4 (`react-native-nitro-modules`), `zustand` v5, `zod` v4, Kotlin (Android Native Module).

**Spec:** `docs/DISTILL_MEMORY.md`

---

## Global Constraints
- **No Expo Go dependency:** Always target Development Builds (`expo prebuild` + `expo-dev-client`).
- **Zero hardcoded dummy data:** Start with clean empty states and a guided onboarding wizard.
- **Exact brand tokens:** `DISTILL_COLORS` in `src/theme/tokens.ts` with Dark Mode default (`#0A0A0A`) and Light Mode (`#FFFFFF`); strict semantic accents (`accent.focus` = `#C41E3A` / `#B91C32`, `accent.ai` = `#A855F7` / `#9333EA`). No decorative gradients.
- **Bilingual RTL/LTR:** Automatic mirroring for Arabic/English plus per-string script direction detection for code-switching titles.
- **1+2 Hard Rule:** Strictly at most 1 `highlight` and at most 2 `secondary` tasks per `date_iso`; overflow routes to `backlog`.
- **Native Sync Guarantee:** Every shield rule, Focus Lock, First-60-Min lock, Strict Mode state, and PIN hash change syncs immediately to Android `SharedPreferences`.
- **Secrets Hygiene:** API keys and Strict Mode PIN hashes stored exclusively in `expo-secure-store` (never MMKV or SQLite).

---

## Critical Architectural Trade-Offs (Phase 0 Decisions)

1. **`expo-audio` vs. `expo-av` on Expo SDK 58**
   - *Finding:* `expo-av` stopped at v16 and was deprecated/removed in modern Expo SDKs (SDK 54+); SDK 58 ships `expo-audio@58.0.x` with full native 16kHz Mono M4A recording support via `RecordingOptions`.
   - *Decision:* Use `expo-audio` behind a dedicated `AudioRecorderService` interface in `src/features/voice/`. Keeps the exact 16kHz Mono M4A spec while avoiding broken native builds on SDK 58.
2. **`react-native-mmkv` v4 (Nitro Modules) vs. v3 (JSI)**
   - *Finding:* `react-native-mmkv@4.3.x` uses `react-native-nitro-modules`, `createMMKV()`, and `.remove()` (renaming `.delete()`).
   - *Decision:* Adopt v4 directly, wrapped in `src/data/storage/kv-store.ts` with a clean interface + in-memory fallback for Node/Jest unit tests.
3. **Sync SQLite (`openDatabaseSync`) + WAL vs. Async-only**
   - *Finding:* Expo SQLite 58's JSI `openDatabaseSync` with `PRAGMA journal_mode = WAL` gives zero-flicker initial state hydration for Zustand stores while supporting parameterized queries.
   - *Decision:* Define a `DatabaseAdapter` interface backed by `expo-sqlite` in production and an in-memory adapter in Jest tests, enabling 100% deterministic unit testing of migrations, repositories, and Zustand stores without device emulators.
4. **Feature-Based Layout + Expo Router `src/app/`**
   - *Decision:* Keep `src/app/` strictly routes-only (per `expo-project-structure`), placing domain modules under `src/features/{planner,shield,voice,analytics,onboarding}`, shared data/storage under `src/data/`, shared stores under `src/stores/`, and design tokens under `src/theme/`.

---

## Review Focus (Top 5 Failure Modes to Pin with Tests)
1. **1+2 Rule Race / Overflow:** Attempting to add a 2nd `highlight` or 3rd `secondary` task for the same `date_iso` must be cleanly rejected or demoted to `backlog`, never silently corrupting slot counts.
2. **20% Buffer Overnight / Cross-Midnight Schedule:** Wake/sleep schedules crossing midnight (e.g. `08:00` wake, `01:00` sleep) or invalid time strings must calculate waking minutes accurately without negative buffer percentages.
3. **Shield Sync Atomicity:** Updating a shield rule, strict mode flag, or allowed window must persist to SQLite AND push a normalized snapshot to the Native Bridge immediately — even if a single rule is toggled off.
4. **RTL & Mixed-Script Detection:** Egyptian Arabic + English code-switching task titles (e.g. `"مذاكرة React Native hooks"`) must detect base script direction cleanly without crashing on empty strings or punctuation.
5. **SQLite Migration Idempotency:** Running `runMigrations(db)` multiple times on an already-migrated DB must be a safe no-op and preserve all existing rows and `user_version`.

---

## Target Directory Tree

```text
DISTILL/
├── assets/
│   └── images/
│       └── distill-logo.png
├── docs/
│   ├── DISTILL_MEMORY.md
│   └── superpowers/plans/
│       └── 2026-11-23-distill-master-plan.md
├── modules/                            # Phase 4: Local Expo Kotlin Native Module
│   └── distill-shield/
├── plugins/                            # Phase 4: Expo Config Plugin (AndroidManifest/Services)
│   └── withDistillShield.ts
├── src/
│   ├── app/                            # Expo Router routes ONLY
│   │   ├── _layout.tsx                 # Root layout: Theme, Fonts, DB init, RTL
│   │   ├── (tabs)/
│   │   │   ├── _layout.tsx             # Minimalist monochrome bottom tabs
│   │   │   ├── index.tsx               # Planner (1+2 Dashboard & 3-Block Timeline)
│   │   │   ├── shield.tsx              # Anti-Scrolling & App Blocker
│   │   │   └── analytics.tsx           # Usage & Focus Analytics
│   │   ├── focus.tsx                   # Full-screen Focus Timer modal
│   │   ├── voice.tsx                   # Voice-to-Plan Frosted Sheet modal
│   │   └── onboarding.tsx              # Guided Permissions & Setup Wizard
│   ├── components/                     # Shared minimalist UI primitives
│   ├── data/
│   │   ├── db/
│   │   │   ├── client.ts               # expo-sqlite openDatabaseSync + WAL
│   │   │   ├── schema.ts               # SQLite DDL + TypeScript row/domain types
│   │   │   ├── migrations.ts           # PRAGMA user_version runner
│   │   │   └── repositories/
│   │   │       ├── tasks-repo.ts
│   │   │       ├── time-blocks-repo.ts
│   │   │       ├── shield-rules-repo.ts
│   │   │       ├── usage-events-repo.ts
│   │   │       └── voice-sessions-repo.ts
│   │   ├── storage/
│   │   │   ├── kv-store.ts             # MMKV v4 wrapper + typed keys
│   │   │   └── secure-store.ts         # expo-secure-store wrapper (API keys, PIN hash)
│   │   └── sync/
│   │       └── native-shield-bridge.ts # JS -> Android SharedPreferences + Event Bus contract
│   ├── features/
│   │   ├── planner/                    # Phase 2: 1+2 Dashboard, 3-Block Timeline, Buffer, Focus Timer
│   │   ├── shield/                     # Phase 4-5: Rules UI, Friction/Reels config, Strict Mode
│   │   ├── voice/                      # Phase 3: expo-audio, Groq Whisper, LLM Planner, Zod
│   │   ├── analytics/                  # Phase 2/4: Usage stats, focus streaks, shield wins
│   │   └── onboarding/                 # Phase 5: Permissions & Wake/Sleep wizard
│   ├── stores/
│   │   ├── use-theme-store.ts
│   │   ├── use-task-store.ts
│   │   ├── use-timeline-store.ts
│   │   ├── use-shield-store.ts
│   │   ├── use-voice-plan-store.ts
│   │   └── index.ts
│   ├── theme/
│   │   ├── tokens.ts                   # Exact DISTILL_COLORS (dark/light), spacing, radius, motion
│   │   ├── typography.ts               # Inter + Cairo type ramp
│   │   ├── rtl.ts                      # RTL/LTR helpers + Arabic script detector
│   │   └── index.ts
│   └── utils/
│       ├── id.ts                       # Collision-resistant ID generator
│       └── time.ts                     # HH:mm parsing, waking minutes, 20% buffer math
├── app.config.ts
├── jest.config.js
├── package.json
└── tsconfig.json
```

---

## Phased Execution Roadmap

### Phase 1: Foundation & Data Layer (Current)
- [ ] **Task 1.1:** Initialize Expo SDK 58 TypeScript project (`expo-dev-client`, `expo-router`, `expo-sqlite`, `react-native-mmkv`, `react-native-nitro-modules`, `expo-secure-store`, `expo-audio`, `expo-haptics`, `expo-blur`, `expo-localization`, `expo-font`, `@expo-google-fonts/inter`, `@expo-google-fonts/cairo`, `react-native-reanimated`, `react-native-gesture-handler`, `zustand`, `zod`, `lucide-react-native`, `react-native-svg`). Configure `app.config.ts`, `tsconfig.json` (strict), `jest.config.js`, and copy `DISTILL-LOGO.png` into `assets/images/distill-logo.png`.
- [ ] **Task 1.2:** Implement `src/theme/tokens.ts` (exact `DISTILL_COLORS` Dark/Light), `src/theme/typography.ts`, `src/theme/rtl.ts`, and `src/stores/use-theme-store.ts`.
- [ ] **Task 1.3:** Implement SQLite layer (`src/data/db/schema.ts`, `migrations.ts`, `client.ts`, and all 5 typed repositories), MMKV v4 wrapper (`src/data/storage/kv-store.ts`), SecureStore wrapper (`src/data/storage/secure-store.ts`), and `NativeShieldBridge` (`src/data/sync/native-shield-bridge.ts`) + `blocked_nodes.default.json`.
- [ ] **Task 1.4:** Implement time/buffer math (`src/utils/time.ts`), Voice Plan Zod schema (`src/features/voice/schema.ts`), and all 5 modular Zustand stores (`useTaskStore`, `useTimelineStore`, `useShieldStore`, `useVoicePlanStore`, `useThemeStore`).
- [ ] **Task 1.5:** Wire clean Expo Router shell (`src/app/_layout.tsx`, tabs, modal stubs) with empty states + font loading + DB bootstrap.
- [ ] **Task 1.6:** Write unit tests covering migrations idempotency, 1+2 rule enforcement, 20% buffer & cross-midnight schedule math, RTL/script detection, Zod Voice Plan validation, and NativeShieldBridge sync payload generation. Run `tsc --noEmit`, Jest test suite, and dependency supply-chain audit.

### Phase 2: 1+2 Planner, 3-Block Timeline & Focus Timer UI
- Build Daily 1+2 Dashboard (Crimson Highlight Hero Card, 2 Secondary Slots, Collapsible Backlog Drawer).
- Build 3-Block Timeline (`deep`, `shallow`, `buffer`) with live 20% Buffer bar & `status.warning` overpack alert.
- Implement First-60-Minutes Shield card & "Start First Step" unlock trigger.
- Build Focus Timer modal (Pomodoro & Stopwatch modes, Reanimated progress ring, haptic beats, Focus Shield activation).

### Phase 3: Multilingual Voice-to-Plan AI Engine
- Implement `expo-audio` 16kHz Mono M4A recorder + live waveform bar visualizer (`accent.ai`).
- Implement Groq Whisper STT client (`whisper-large-v3-turbo` -> `whisper-large-v3` fallback).
- Implement modular `AIProvider` (`GroqProvider`, `OpenRouterProvider`) injecting time, tasks, buffer capacity, and detected language + 1 automatic Zod repair/retry loop.
- Build Frosted-Glass Plan Preview Sheet (`bg.glass` + `expo-blur`) with inline edits and One-Tap Apply to SQLite + Android `SharedPreferences`.
- Security scan of API clients & secret storage.

### Phase 4: Native Android Shield Engine (Kotlin + Expo Config Plugin)
- Create local Expo Module `modules/distill-shield/` (Kotlin + TypeScript spec).
- Implement `SharedPreferences` sync bridge (`distill_shield_prefs`), `ShieldForegroundService`, `BootCompletedReceiver`.
- Implement `UsageTrackerModule` (`UsageStatsManager`).
- Implement `FrictionOverlayService` (`SYSTEM_ALERT_WINDOW` pure `#000000` 10-second breathing countdown + open caps + session auto-close).
- Implement `ReelsBlockerAccessibilityService` (`AccessibilityService` + updatable `blocked_nodes.json` + `GLOBAL_ACTION_BACK`) and bidirectional JS Event Bus.
- Implement Expo Config Plugin (`plugins/withDistillShield.ts`) for AndroidManifest permissions, services, and `accessibility_service_config.xml`.

### Phase 5: Strict Mode, Permissions Wizard & Security Audit
- Implement `StrictModeGuard` (Settings/App Info/Uninstall/Accessibility interception + salted PBKDF2/SHA-256 PIN unlock).
- Build Guided Android Permissions Onboarding Wizard (Usage Access, Overlay, Accessibility, Battery Optimization exemption, Wake/Sleep setup).
- Add offline fallbacks, React Error Boundaries, and run full security audit + verification pass.
