# DISTILL

Minimalist productivity and digital wellbeing mobile application combining:

1. **Energy-Based Time Management** — 1+2 Rule, 3-Block Daily Timeline (`deep`, `shallow`, `buffer`), 20% Buffer Engine, and First-60-Minutes Shield.
2. **Multi-Layer Anti-Scrolling & Surgical Reels/Shorts Blocker** — Native Android Kotlin Shield Engine (`UsageStatsManager`, `SYSTEM_ALERT_WINDOW`, `AccessibilityService`, `StrictModeGuard`, `BootCompletedReceiver`).
3. **Multilingual Voice-to-Plan AI Engine** — Arabic, Egyptian Arabic dialect, English, and bilingual code-switching via `expo-audio` (16kHz Mono M4A), Groq Whisper, and Zod-validated Groq/OpenRouter planning.

## Architecture & Docs
- System Blueprint & Persistent Memory: [docs/DISTILL_MEMORY.md](docs/DISTILL_MEMORY.md)
- Master Implementation Plan: [docs/superpowers/plans/2026-11-23-distill-master-plan.md](docs/superpowers/plans/2026-11-23-distill-master-plan.md)

## Development Commands

> **Important:** DISTILL requires Expo Development Builds (`expo prebuild` / `expo-dev-client`) for `react-native-mmkv` (Nitro Modules) and custom Kotlin Android Native Modules. Do not run in Expo Go.

```bash
npm run typecheck   # Strict TypeScript check
npm test            # Vitest unit test suite (SQLite migrations, stores, RTL, Zod)
npm run prebuild    # Generate native android/ and ios/ directories
npm run android     # Build and launch Android development client
```
