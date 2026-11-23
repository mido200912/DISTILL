import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetDatabaseClient, setDatabaseAdapter } from '@/data/db/client';
import { createTestSQLiteAdapter } from '@/data/db/test-sqlite-adapter';
import { createMemoryKVStore, setKVStoreAdapter } from '@/data/storage/kv-store';
import { refreshBlockedNodesRemoteConfig } from '@/data/sync/blocked-nodes-updater';
import {
  getBlockedNodesConfig,
  setNativeShieldModule,
} from '@/data/sync/native-shield-bridge';
import { useShieldStore } from '@/stores/use-shield-store';
import {
  evaluateShieldRuleDecision,
  isWithinAllowedWindow,
} from './shield-evaluator';
import {
  ACCESSIBILITY_SERVICE_CONFIG_XML,
  applyDistillShieldManifest,
  DISTILL_REQUIRED_PERMISSIONS,
  DISTILL_SERVICE_NAMES,
  type AndroidManifestLike,
} from '../../../plugins/shield-manifest';

describe('Phase 4: Remote Config blocked_nodes.json Updater (HTTPS + Zod)', () => {
  beforeEach(() => {
    setKVStoreAdapter(createMemoryKVStore());
  });

  it('rejects non-HTTPS URLs and falls back cleanly to bundled defaults', async () => {
    const fetchSpy = vi.fn() as unknown as typeof fetch;
    const res = await refreshBlockedNodesRemoteConfig({
      remoteUrl: 'http://insecure.example.com/blocked_nodes.json',
      fetchImpl: fetchSpy,
    });

    expect(res.updated).toBe(false);
    expect(res.reason).toBe('INSECURE_URL');
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(res.config.targets['com.instagram.android']).toBeDefined();
  });

  it('rejects malformed payloads via Zod without corrupting cached config', async () => {
    const mockFetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          version: 99,
          updated_at: '2026-11-23',
          targets: {
            'not a valid pkg': {
              app_label: 'Bad',
              blocked_view_ids: ['invalid-id-without-colon'],
              blocked_tab_ids: [],
              blocked_content_descriptions: [],
            },
          },
        }),
        { status: 200 },
      ),
    ) as unknown as typeof fetch;

    const res = await refreshBlockedNodesRemoteConfig({
      remoteUrl: 'https://cdn.distill.app/blocked_nodes.json',
      fetchImpl: mockFetch,
    });

    expect(res.updated).toBe(false);
    expect(res.reason).toBe('INVALID_SCHEMA');
    expect(getBlockedNodesConfig().version).toBe(1);
  });

  it('validates, caches, and triggers native sync on a newer valid config', async () => {
    const onUpdated = vi.fn();
    const validV2 = {
      version: 2,
      updated_at: '2026-11-24T00:00:00Z',
      targets: {
        'com.instagram.android': {
          app_label: 'Instagram',
          blocked_view_ids: ['com.instagram.android:id/clips_viewer_view_pager'],
          blocked_tab_ids: ['com.instagram.android:id/clips_tab'],
          blocked_content_descriptions: ['Reels', 'ريلز'],
        },
      },
    };

    const mockFetch = vi.fn(async () =>
      new Response(JSON.stringify(validV2), { status: 200 }),
    ) as unknown as typeof fetch;

    const res = await refreshBlockedNodesRemoteConfig({
      remoteUrl: 'https://cdn.distill.app/blocked_nodes.json',
      fetchImpl: mockFetch,
      onUpdated,
    });

    expect(res.updated).toBe(true);
    expect(res.config.version).toBe(2);
    expect(getBlockedNodesConfig().version).toBe(2);
    expect(onUpdated).toHaveBeenCalledTimes(1);
  });
});

describe('Phase 4: Native Event Queue Draining & SQLite Deduplication', () => {
  let db: ReturnType<typeof createTestSQLiteAdapter>;

  beforeEach(() => {
    db = createTestSQLiteAdapter();
    setDatabaseAdapter(db);
    setKVStoreAdapter(createMemoryKVStore());
    useShieldStore.getState().hydrateShield();
  });

  afterEach(() => {
    setNativeShieldModule(null);
    resetDatabaseClient();
    db.close();
  });

  it('drains queued background events into SQLite usage_events and deduplicates by event id', async () => {
    const now = Date.now();
    const queuedBatch = [
      {
        id: 'nevt_fixed_1',
        type: 'ON_REELS_BLOCKED' as const,
        packageName: 'com.instagram.android',
        durationSec: 0,
        timestamp: now,
      },
      {
        id: 'nevt_fixed_2',
        type: 'ON_FRICTION_CANCELLED' as const,
        packageName: 'com.google.android.youtube',
        durationSec: 10,
        timestamp: now,
      },
    ];

    setNativeShieldModule({
      syncShieldConfig: async () => true,
      drainPendingEvents: async () => queuedBatch,
    });

    const firstCount = await useShieldStore.getState().drainNativeEvents();
    expect(firstCount).toBe(2);
    expect(useShieldStore.getState().summary.reelsBlocked).toBe(1);
    expect(useShieldStore.getState().summary.frictionCancels).toBe(1);

    // Draining identical event IDs again must NOT duplicate SQLite rows
    await useShieldStore.getState().drainNativeEvents();
    expect(useShieldStore.getState().todayEvents).toHaveLength(2);
    expect(useShieldStore.getState().summary.reelsBlocked).toBe(1);
  });
});

describe('Phase 4: Shield Enforcement Evaluator (Mirrored Kotlin Rules)', () => {
  const baseRule = {
    package_name: 'com.instagram.android',
    app_label: 'Instagram',
    block_reels_only: true,
    daily_open_limit: 5,
    session_minutes_limit: 7,
    allowed_window_start: null,
    allowed_window_end: null,
    is_enabled: true,
  };

  const baseCtx = {
    focusLockUntilTs: null,
    first60Enabled: true,
    wakeTime: '07:00',
    first60UnlockedDate: '2026-11-23',
    globalAllowedStart: null,
    globalAllowedEnd: null,
  };

  it('enforces priority order: Focus Lock > First-60 > Allowed Window > Active Session > Daily Cap > Friction', () => {
    const at1400 = new Date(2026, 10, 23, 14, 0, 0);

    // 1. Focus Lock wins
    expect(
      evaluateShieldRuleDecision({
        context: { ...baseCtx, focusLockUntilTs: at1400.getTime() + 60_000 },
        rule: baseRule,
        dailyOpensUsed: 0,
        activeSessionExpiryMs: at1400.getTime() + 300_000,
        now: at1400,
      }),
    ).toBe('HARD_BLOCK_FOCUS_LOCK');

    // 2. First-60-Min morning lock when unlocked date !== today
    const at0725 = new Date(2026, 10, 23, 7, 25, 0);
    expect(
      evaluateShieldRuleDecision({
        context: { ...baseCtx, first60UnlockedDate: null },
        rule: baseRule,
        dailyOpensUsed: 0,
        activeSessionExpiryMs: 0,
        now: at0725,
      }),
    ).toBe('HARD_BLOCK_FIRST_60');

    // 3. Allowed Scrolling Window (including cross-midnight 22:00 - 01:00)
    expect(isWithinAllowedWindow(23 * 60 + 30, '22:00', '01:00')).toBe(true);
    expect(isWithinAllowedWindow(0 * 60 + 30, '22:00', '01:00')).toBe(true);
    expect(isWithinAllowedWindow(14 * 60, '22:00', '01:00')).toBe(false);

    expect(
      evaluateShieldRuleDecision({
        context: baseCtx,
        rule: { ...baseRule, allowed_window_start: '21:00', allowed_window_end: '22:00' },
        dailyOpensUsed: 0,
        activeSessionExpiryMs: 0,
        now: at1400,
      }),
    ).toBe('HARD_BLOCK_OUTSIDE_WINDOW');

    // 4. Active session allows uninterrupted use inside allowed window
    expect(
      evaluateShieldRuleDecision({
        context: baseCtx,
        rule: baseRule,
        dailyOpensUsed: 5,
        activeSessionExpiryMs: at1400.getTime() + 120_000,
        now: at1400,
      }),
    ).toBe('ALLOW');

    // 5. Daily open cap exhausted -> hard block
    expect(
      evaluateShieldRuleDecision({
        context: baseCtx,
        rule: baseRule,
        dailyOpensUsed: 5,
        activeSessionExpiryMs: 0,
        now: at1400,
      }),
    ).toBe('HARD_BLOCK_DAILY_LIMIT');

    // 6. Within limits -> 10-second friction overlay
    expect(
      evaluateShieldRuleDecision({
        context: baseCtx,
        rule: baseRule,
        dailyOpensUsed: 2,
        activeSessionExpiryMs: 0,
        now: at1400,
      }),
    ).toBe('SHOW_FRICTION');
  });
});

describe('Phase 4: Expo Config Plugin Manifest Hardening & Idempotency', () => {
  it('injects all required permissions, Android 14 specialUse FGS, exported flags, and is idempotent', () => {
    const emptyManifest: AndroidManifestLike = {
      manifest: {
        $: { 'xmlns:android': 'http://schemas.android.com/apk/res/android' },
        application: [{ $: { 'android:name': '.MainApplication' } }],
      },
    };

    // Apply twice to verify strict idempotency
    const once = applyDistillShieldManifest(emptyManifest);
    const twice = applyDistillShieldManifest(once);

    const perms = (twice.manifest['uses-permission'] ?? []).map(
      (p) => p.$?.['android:name'],
    );
    for (const required of DISTILL_REQUIRED_PERMISSIONS) {
      expect(perms.filter((p) => p === required)).toHaveLength(1);
    }
    // Never requests overbroad QUERY_ALL_PACKAGES
    expect(perms).not.toContain('android.permission.QUERY_ALL_PACKAGES');

    const app = twice.manifest.application?.[0] as unknown as {
      $: Record<string, string>;
      service: Array<{
        $: Record<string, string>;
        property?: Array<{ $: Record<string, string> }>;
      }>;
      receiver: Array<{ $: Record<string, string> }>;
    };

    // Phase 5 manifest security hardening
    expect(app.$['android:allowBackup']).toBe('false');
    expect(app.$['android:usesCleartextTraffic']).toBe('false');

    expect(app.service).toHaveLength(3);
    const fgs = app.service.find(
      (s) => s.$['android:name'] === DISTILL_SERVICE_NAMES.FOREGROUND,
    );
    expect(fgs?.$['android:exported']).toBe('false');
    expect(fgs?.$['android:foregroundServiceType']).toBe('specialUse');
    expect(fgs?.property?.[0]?.$['android:name']).toBe(
      'android.app.PROPERTY_SPECIAL_USE_FGS_SUBTYPE',
    );

    const overlay = app.service.find(
      (s) => s.$['android:name'] === DISTILL_SERVICE_NAMES.OVERLAY,
    );
    expect(overlay?.$['android:exported']).toBe('false');

    const a11y = app.service.find(
      (s) => s.$['android:name'] === DISTILL_SERVICE_NAMES.ACCESSIBILITY,
    );
    expect(a11y?.$['android:exported']).toBe('false');
    expect(a11y?.$['android:permission']).toBe(
      'android.permission.BIND_ACCESSIBILITY_SERVICE',
    );

    expect(app.receiver).toHaveLength(1);
    expect(app.receiver[0]?.$['android:permission']).toBe(
      'android.permission.RECEIVE_BOOT_COMPLETED',
    );

    expect(ACCESSIBILITY_SERVICE_CONFIG_XML).toContain(
      'android:canRetrieveWindowContent="true"',
    );
  });
});
