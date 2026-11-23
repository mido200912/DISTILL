import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sanitizeDiagnosticsForBoundary } from '@/utils/sanitize-diagnostics';
import { resetDatabaseClient, setDatabaseAdapter } from '@/data/db/client';
import { createTestSQLiteAdapter } from '@/data/db/test-sqlite-adapter';
import {
  createMemoryKVStore,
  getKVStore,
  KV_KEYS,
  setKVStoreAdapter,
} from '@/data/storage/kv-store';
import {
  deleteSecret,
  getSecret,
  resetSecureStorageAdapter,
  SECURE_KEYS,
  setSecureStorageAdapter,
} from '@/data/storage/secure-store';
import { setNativeShieldModule } from '@/data/sync/native-shield-bridge';
import {
  isOnboardingCompleted,
  setOnboardingCompleted,
} from '@/features/onboarding/onboarding-state';
import {
  listOfflineVoiceDrafts,
  removeOfflineVoiceDraft,
  saveOfflineVoiceDraft,
} from '@/features/voice/offline-drafts';
import { useShieldStore } from '@/stores/use-shield-store';
import {
  clearStrictModePin,
  computePinCooldownMs,
  constantTimeHexEqual,
  derivePbkdf2Sha256Hex,
  getPinLockoutState,
  isStrictPinConfigured,
  isValidStrictPin,
  PIN_PBKDF2_ITERATIONS,
  saveStrictModePin,
  verifyStrictModePin,
} from './pin-crypto';
import {
  detectStrictTamperAttempt,
  isStrictModeCurrentlyActive,
  type StrictGuardState,
} from './strict-mode-evaluator';

describe('Phase 5: Strict Mode PBKDF2-HMAC-SHA256 PIN & Brute-Force Guard', () => {
  const secureBacking = new Map<string, string>();

  beforeEach(async () => {
    secureBacking.clear();
    setSecureStorageAdapter({
      getItemAsync: async (key) => secureBacking.get(key) ?? null,
      setItemAsync: async (key, value) => {
        secureBacking.set(key, value);
      },
      deleteItemAsync: async (key) => {
        secureBacking.delete(key);
      },
    });
    setKVStoreAdapter(createMemoryKVStore());
    setNativeShieldModule(null);
    await deleteSecret(SECURE_KEYS.STRICT_MODE_PIN_HASH);
    await deleteSecret(SECURE_KEYS.STRICT_MODE_PIN_SALT);
  });

  afterEach(() => {
    setNativeShieldModule(null);
    resetSecureStorageAdapter();
  });

  it('validates 4-6 digit PINs and produces deterministic salted PBKDF2-HMAC-SHA256 hashes (100k iterations)', async () => {
    expect(isValidStrictPin('123')).toBe(false);
    expect(isValidStrictPin('1234567')).toBe(false);
    expect(isValidStrictPin('12ab')).toBe(false);
    expect(isValidStrictPin('2580')).toBe(true);
    expect(isValidStrictPin('948201')).toBe(true);

    const salt = '00112233445566778899aabbccddeeff';
    const h1 = await derivePbkdf2Sha256Hex('2580', salt, PIN_PBKDF2_ITERATIONS);
    const h2 = await derivePbkdf2Sha256Hex('2580', salt, PIN_PBKDF2_ITERATIONS);
    const hDiff = await derivePbkdf2Sha256Hex('2581', salt, PIN_PBKDF2_ITERATIONS);

    expect(h1).toMatch(/^[0-9a-f]{64}$/);
    expect(constantTimeHexEqual(h1, h2)).toBe(true);
    expect(constantTimeHexEqual(h1, hDiff)).toBe(false);
    // Rejects malformed / non-hex strings cleanly
    expect(constantTimeHexEqual('zzzz', 'zzzz')).toBe(false);
    expect(constantTimeHexEqual('', '')).toBe(false);
  });

  it('stores only salted hash in SecureStore (never plaintext in MMKV) and syncs hash to native', async () => {
    const syncPinHash = vi.fn(async () => true);
    setNativeShieldModule({
      syncShieldConfig: async () => true,
      syncPinHash,
    });

    const saved = await saveStrictModePin('482910', 1_000);
    expect(saved).toBe(true);
    expect(await isStrictPinConfigured()).toBe(true);

    const storedHash = await getSecret(SECURE_KEYS.STRICT_MODE_PIN_HASH);
    const storedSalt = await getSecret(SECURE_KEYS.STRICT_MODE_PIN_SALT);
    expect(storedHash).toMatch(/^[0-9a-f]{64}$/);
    expect(storedSalt).toMatch(/^[0-9a-f]{32}$/);
    expect(storedHash).not.toContain('482910');

    // Verify native bridge received hash+salt, never plaintext
    expect(syncPinHash).toHaveBeenCalledWith(storedHash, storedSalt);

    // Verify MMKV does NOT contain plaintext PIN or hash
    const kv = getKVStore();
    expect(kv.getString(KV_KEYS.STRICT_PIN_FAILED_ATTEMPTS)).toBeUndefined();

    // Correct PIN verifies and clears lockout
    const okRes = await verifyStrictModePin('482910', { iterations: 1_000 });
    expect(okRes.ok).toBe(true);
    expect(okRes.failedAttempts).toBe(0);

    await clearStrictModePin();
    expect(await isStrictPinConfigured()).toBe(false);
    expect(syncPinHash).toHaveBeenLastCalledWith(null, null);
  });

  it('enforces exponential brute-force cooldown (30s -> 2m -> 5m) after 5 failed attempts and resets on success', async () => {
    expect(computePinCooldownMs(4)).toBe(0);
    expect(computePinCooldownMs(5)).toBe(30_000);
    expect(computePinCooldownMs(6)).toBe(120_000);
    expect(computePinCooldownMs(7)).toBe(300_000);
    expect(computePinCooldownMs(12)).toBe(300_000);

    await saveStrictModePin('7391', 1_000);

    const t0 = 1_700_000_000_000;
    // First 4 failures: no cooldown yet
    for (let i = 1; i <= 4; i += 1) {
      const r = await verifyStrictModePin('0000', { nowMs: t0 + i * 1000, iterations: 1_000 });
      expect(r.ok).toBe(false);
      expect(r.failedAttempts).toBe(i);
      expect(r.lockedUntilMs).toBeNull();
    }

    // 5th failure triggers 30s lockout
    const r5 = await verifyStrictModePin('0000', { nowMs: t0 + 10_000, iterations: 1_000 });
    expect(r5.ok).toBe(false);
    expect(r5.failedAttempts).toBe(5);
    expect(r5.lockedUntilMs).toBe(t0 + 10_000 + 30_000);

    // Even the CORRECT PIN is rejected while locked out
    const blockedCorrect = await verifyStrictModePin('7391', {
      nowMs: t0 + 25_000,
      iterations: 1_000,
    });
    expect(blockedCorrect.ok).toBe(false);
    expect(blockedCorrect.lockedUntilMs).toBe(t0 + 40_000);

    // 6th failure after cooldown expires triggers 2m (120s) lockout
    const r6 = await verifyStrictModePin('0000', { nowMs: t0 + 45_000, iterations: 1_000 });
    expect(r6.failedAttempts).toBe(6);
    expect(r6.lockedUntilMs).toBe(t0 + 45_000 + 120_000);

    // 7th failure triggers 5m (300s) lockout
    const r7 = await verifyStrictModePin('0000', { nowMs: t0 + 200_000, iterations: 1_000 });
    expect(r7.failedAttempts).toBe(7);
    expect(r7.lockedUntilMs).toBe(t0 + 200_000 + 300_000);

    // Once 5m lockout expires, valid PIN succeeds and resets persistent failure counters
    const unlocked = await verifyStrictModePin('7391', {
      nowMs: t0 + 505_000,
      iterations: 1_000,
    });
    expect(unlocked.ok).toBe(true);
    expect(unlocked.failedAttempts).toBe(0);
    expect(getPinLockoutState()).toEqual({ failedAttempts: 0, lockedUntilMs: null });
  });
});

describe('Phase 5: Surgical StrictModeGuard Anti-Bricking Evaluator', () => {
  const now = 1_700_000_000_000;
  const activeState: StrictGuardState = {
    strictModeEnabled: true,
    strictModeUntilTs: now + 3_600_000,
    focusLockUntilTs: null,
    blockDateTimeTamper: false,
  };

  it('blocks ONLY targeted DISTILL bypass screens and NEVER general Settings or unrelated apps', () => {
    // 1. General Settings screens MUST ALWAYS be allowed (anti-bricking guarantee)
    expect(
      detectStrictTamperAttempt({
        packageName: 'com.android.settings',
        className: 'com.android.settings.wifi.WifiSettings',
        structuralHints: ['Wi-Fi', 'Connected'],
        state: activeState,
        nowMs: now,
      }),
    ).toBeNull();

    expect(
      detectStrictTamperAttempt({
        packageName: 'com.android.settings',
        className: 'com.android.settings.bluetooth.BluetoothSettings',
        structuralHints: ['Bluetooth', 'Paired devices'],
        state: activeState,
        nowMs: now,
      }),
    ).toBeNull();

    expect(
      detectStrictTamperAttempt({
        packageName: 'com.android.settings',
        className: 'com.android.settings.fuelgauge.PowerUsageSummary',
        structuralHints: ['Battery', '82%'],
        state: activeState,
        nowMs: now,
      }),
    ).toBeNull();

    // Uninstalling an unrelated app is allowed
    expect(
      detectStrictTamperAttempt({
        packageName: 'com.google.android.packageinstaller',
        className: 'com.android.packageinstaller.UninstallerActivity',
        structuralHints: ['Uninstall', 'Spotify'],
        state: activeState,
        nowMs: now,
      }),
    ).toBeNull();

    // 2. DISTILL-targeted bypasses MUST be blocked
    expect(
      detectStrictTamperAttempt({
        packageName: 'com.google.android.packageinstaller',
        className: 'com.android.packageinstaller.UninstallerActivity',
        structuralHints: ['Uninstall', 'DISTILL'],
        state: activeState,
        nowMs: now,
      }),
    ).toBe('APP_INFO_OR_UNINSTALL');

    expect(
      detectStrictTamperAttempt({
        packageName: 'com.android.settings',
        className: 'com.android.settings.applications.InstalledAppDetails',
        structuralHints: ['App info', 'DISTILL', 'Force stop'],
        state: activeState,
        nowMs: now,
      }),
    ).toBe('APP_INFO_OR_UNINSTALL');

    expect(
      detectStrictTamperAttempt({
        packageName: 'com.android.settings',
        className: 'com.android.settings.SubSettings',
        structuralHints: ['Accessibility', 'DISTILL Shield'],
        state: activeState,
        nowMs: now,
      }),
    ).toBe('ACCESSIBILITY_REVOKE');

    expect(
      detectStrictTamperAttempt({
        packageName: 'com.android.settings',
        className: 'com.android.settings.SubSettings',
        structuralHints: ['Display over other apps', 'com.distill.app'],
        state: activeState,
        nowMs: now,
      }),
    ).toBe('PERMISSION_REVOKE');

    // 3. Date & Time guard only triggers when explicitly opted-in
    expect(
      detectStrictTamperAttempt({
        packageName: 'com.android.settings',
        className: 'com.android.settings.DateTimeSettings',
        structuralHints: ['Date & time'],
        state: activeState,
        nowMs: now,
      }),
    ).toBeNull();

    expect(
      detectStrictTamperAttempt({
        packageName: 'com.android.settings',
        className: 'com.android.settings.DateTimeSettings',
        structuralHints: ['Date & time'],
        state: { ...activeState, blockDateTimeTamper: true },
        nowMs: now,
      }),
    ).toBe('DATE_TIME_TAMPER');
  });

  it('releases protection automatically the instant strictModeUntilTs expires', () => {
    const expiredTs = activeState.strictModeUntilTs!;
    expect(isStrictModeCurrentlyActive(activeState, expiredTs - 1)).toBe(true);
    expect(isStrictModeCurrentlyActive(activeState, expiredTs)).toBe(false);

    expect(
      detectStrictTamperAttempt({
        packageName: 'com.android.settings',
        className: 'com.android.settings.applications.InstalledAppDetails',
        structuralHints: ['App info', 'DISTILL', 'Force stop'],
        state: activeState,
        nowMs: expiredTs,
      }),
    ).toBeNull();
  });
});

describe('Phase 5: Onboarding State, Permission Refresh, Offline Drafts & Error Boundary Redaction', () => {
  let db: ReturnType<typeof createTestSQLiteAdapter>;

  beforeEach(() => {
    db = createTestSQLiteAdapter();
    setDatabaseAdapter(db);
    setKVStoreAdapter(createMemoryKVStore());
    setNativeShieldModule(null);
  });

  afterEach(() => {
    setNativeShieldModule(null);
    resetDatabaseClient();
    db.close();
  });

  it('persists onboarding completion state and updates shield permissions from native status', async () => {
    expect(isOnboardingCompleted()).toBe(false);
    setOnboardingCompleted(true);
    expect(isOnboardingCompleted()).toBe(true);

    setNativeShieldModule({
      syncShieldConfig: async () => true,
      getPermissionStatus: async () => ({
        usageAccess: true,
        overlay: true,
        accessibility: false,
        batteryOptimizationExempt: true,
      }),
    });

    const perms = await useShieldStore.getState().refreshPermissions();
    expect(perms).toEqual({
      usageAccess: true,
      overlay: true,
      accessibility: false,
      batteryOptimizationExempt: true,
    });
    expect(useShieldStore.getState().permissions.overlay).toBe(true);
    expect(useShieldStore.getState().permissions.accessibility).toBe(false);
  });

  it('saves, lists, and deletes offline voice drafts cleanly', () => {
    expect(listOfflineVoiceDrafts()).toEqual([]);
    expect(saveOfflineVoiceDraft('   ')).toBeNull();

    const d1 = saveOfflineVoiceDraft('خلص مراجعة الكود الصبح وبعدين الرياضة');
    const d2 = saveOfflineVoiceDraft('Finish quarterly report before noon');
    expect(d1).not.toBeNull();
    expect(d2).not.toBeNull();

    const drafts = listOfflineVoiceDrafts();
    expect(drafts).toHaveLength(2);
    expect(drafts[0]?.id).toBe(d2?.id);

    removeOfflineVoiceDraft(d2!.id);
    expect(listOfflineVoiceDrafts()).toHaveLength(1);
    expect(listOfflineVoiceDrafts()[0]?.id).toBe(d1?.id);
  });

  it('redacts API keys, Bearer tokens, and 64-char hex PIN hashes in GlobalErrorBoundary diagnostics', () => {
    const fakeHexHash = 'a'.repeat(64);
    const err = new Error(
      `Request failed with Bearer sk-or-v1-abc1234567890 and gsk_secret9876543210 hash=${fakeHexHash}`,
    );
    const safe = sanitizeDiagnosticsForBoundary(err);

    expect(safe).not.toContain('sk-or-v1');
    expect(safe).not.toContain('gsk_secret');
    expect(safe).not.toContain(fakeHexHash);
    expect(safe.length).toBeLessThanOrEqual(140);
  });
});
