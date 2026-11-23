import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('react-native', () => ({
  Platform: { OS: 'android' },
}));

vi.mock('expo-sqlite', () => ({
  openDatabaseSync: vi.fn(),
}));

import { resetDatabaseClient, setDatabaseAdapter } from '@/data/db/client';
import { createTestSQLiteAdapter } from '@/data/db/test-sqlite-adapter';
import {
  createMemoryKVStore,
  getKVStore,
  KV_KEYS,
  setKVStoreAdapter,
} from '@/data/storage/kv-store';
import {
  setNativeShieldModule,
  type NativeShieldSyncPayload,
} from '@/data/sync/native-shield-bridge';
import { VoicePlanSchema } from '@/features/voice/schema';
import {
  useShieldStore,
  useTaskStore,
  useTimelineStore,
  useVoicePlanStore,
} from '@/stores';
import { calculateBufferMetrics, calculateWakingMinutes } from '@/utils/time';

describe('DISTILL Core Stores, 1+2 Rule, 20% Buffer, Shield Sync & Voice Plan', () => {
  let db: ReturnType<typeof createTestSQLiteAdapter>;
  let syncedPayloads: NativeShieldSyncPayload[];

  beforeEach(() => {
    db = createTestSQLiteAdapter();
    setDatabaseAdapter(db);
    setKVStoreAdapter(createMemoryKVStore());

    syncedPayloads = [];
    setNativeShieldModule({
      syncShieldConfig: (json: string) => {
        syncedPayloads.push(JSON.parse(json) as NativeShieldSyncPayload);
        return true;
      },
    });

    useTaskStore.getState().loadTasksForDate('2026-11-23');
    useTimelineStore.getState().hydrateSchedule('2026-11-23');
    useShieldStore.getState().hydrateShield();
    useVoicePlanStore.getState().hydrateSessions();
    useVoicePlanStore.getState().resetDraft();
  });

  afterEach(() => {
    setNativeShieldModule(null);
    resetDatabaseClient();
    db.close();
  });

  it('strictly enforces the 1+2 Rule per date', () => {
    const store = useTaskStore.getState();

    const h1 = store.addTask({
      title: 'Architect Android Shield Module',
      role: 'highlight',
      block_type: 'deep',
      estimated_minutes: 120,
      date_iso: '2026-11-23',
    });
    expect(h1.ok).toBe(true);

    // 2nd highlight rejected unless demoteExistingHighlight is set
    const h2 = store.addTask({
      title: 'Another Highlight',
      role: 'highlight',
      block_type: 'deep',
      estimated_minutes: 60,
      date_iso: '2026-11-23',
    });
    expect(h2).toEqual({ ok: false, error: 'HIGHLIGHT_LIMIT_REACHED' });

    // Max 2 secondary tasks
    expect(
      store.addTask({
        title: 'Secondary 1',
        role: 'secondary',
        block_type: 'shallow',
        estimated_minutes: 30,
        date_iso: '2026-11-23',
      }).ok,
    ).toBe(true);
    expect(
      store.addTask({
        title: 'Secondary 2',
        role: 'secondary',
        block_type: 'shallow',
        estimated_minutes: 45,
        date_iso: '2026-11-23',
      }).ok,
    ).toBe(true);

    const s3 = store.addTask({
      title: 'Secondary 3 overflow',
      role: 'secondary',
      block_type: 'shallow',
      estimated_minutes: 20,
      date_iso: '2026-11-23',
    });
    expect(s3).toEqual({ ok: false, error: 'SECONDARY_LIMIT_REACHED' });

    // Completing Daily Highlight marks the day as won
    expect(useTaskStore.getState().isDayWon()).toBe(false);
    if (h1.ok) {
      useTaskStore.getState().setTaskStatus(h1.task.id, 'done');
    }
    expect(useTaskStore.getState().isDayWon()).toBe(true);
  });

  it('computes 20% Buffer Engine accurately including cross-midnight wake/sleep schedules', () => {
    // Wake 08:00, Sleep 01:00 -> 17h = 1020 waking minutes -> 204m required buffer -> 816m max work
    expect(calculateWakingMinutes('08:00', '01:00')).toBe(1020);
    const healthy = calculateBufferMetrics('08:00', '01:00', 480);
    expect(healthy.requiredBufferMinutes).toBe(204);
    expect(healthy.maxSchedulableMinutes).toBe(816);
    expect(healthy.isOverpacked).toBe(false);

    const overpacked = calculateBufferMetrics('08:00', '01:00', 850);
    expect(overpacked.isOverpacked).toBe(true);

    // Timeline store recalculates buffer live and ignores 'buffer' blocks as work
    useTimelineStore.getState().setWakeSleepSchedule('07:00', '23:00'); // 960m waking -> 768m max work
    useTimelineStore.getState().addTimeBlock({
      type: 'deep',
      start_time: '09:00',
      end_time: '12:00', // 180m
    });
    useTimelineStore.getState().addTimeBlock({
      type: 'buffer',
      start_time: '12:00',
      end_time: '14:00', // excluded from work
    });
    expect(useTimelineStore.getState().bufferMetrics.scheduledMinutes).toBe(180);
    expect(useTimelineStore.getState().bufferMetrics.isOverpacked).toBe(false);
  });

  it('handles First-60-Minutes Shield activation and highlight unlock', () => {
    useTimelineStore.getState().setWakeSleepSchedule('07:00', '23:00');
    useTimelineStore.getState().setFirst60Enabled(true);

    const at0730 = new Date(2026, 10, 23, 7, 30, 0);
    const at0805 = new Date(2026, 10, 23, 8, 5, 0);

    expect(useTimelineStore.getState().isFirst60ShieldActive(at0730)).toBe(true);
    expect(useTimelineStore.getState().isFirst60ShieldActive(at0805)).toBe(false);

    useTimelineStore.getState().unlockFirst60ForDate('2026-11-23');
    expect(useTimelineStore.getState().isFirst60ShieldActive(at0730)).toBe(false);
  });

  it('immediately syncs every shield mutation to Android SharedPreferences bridge & ingests native events', async () => {
    await useShieldStore.getState().upsertRule({
      package_name: 'com.instagram.android',
      app_label: 'Instagram',
      block_reels_only: true,
      daily_open_limit: 5,
      session_minutes_limit: 7,
      allowed_window_start: '21:00',
      allowed_window_end: '22:00',
      is_enabled: true,
    });

    expect(syncedPayloads).toHaveLength(1);
    expect(syncedPayloads[0]?.rules).toHaveLength(1);
    expect(syncedPayloads[0]?.blockedNodes.targets['com.instagram.android']).toBeDefined();
    expect(getKVStore().getString(KV_KEYS.LAST_NATIVE_SYNC_JSON)).toBeTruthy();

    await useShieldStore.getState().setStrictMode(true, Date.now() + 3600_000);
    expect(syncedPayloads).toHaveLength(2);
    expect(syncedPayloads[1]?.strictModeEnabled).toBe(true);

    // Native event bus ingestion updates live counters
    useShieldStore.getState().ingestNativeEvent({
      type: 'ON_REELS_BLOCKED',
      packageName: 'com.instagram.android',
      durationSec: 0,
      timestamp: Date.now(),
    });
    useShieldStore.getState().ingestNativeEvent({
      type: 'ON_FRICTION_CANCELLED',
      packageName: 'com.instagram.android',
      durationSec: 10,
      timestamp: Date.now(),
    });

    expect(useShieldStore.getState().summary.reelsBlocked).toBe(1);
    expect(useShieldStore.getState().summary.frictionCancels).toBe(1);
  });

  it('validates VoicePlan Zod schema strictly and applies plan atomically to tasks, timeline & shield', async () => {
    // Rejects >2 secondary_tasks
    const invalid = VoicePlanSchema.safeParse({
      detected_language: 'ar',
      cleaned_transcript: 'خطتي اليوم',
      daily_highlight: {
        title: 'إنهاء المعمارية',
        estimated_minutes: 90,
        block_type: 'deep_work',
        suggested_start_time: '09:00',
      },
      secondary_tasks: [
        { title: '1', estimated_minutes: 30, block_type: 'shallow_work', suggested_start_time: '11:00' },
        { title: '2', estimated_minutes: 30, block_type: 'shallow_work', suggested_start_time: '12:00' },
        { title: '3', estimated_minutes: 30, block_type: 'shallow_work', suggested_start_time: '13:00' },
      ],
      backlog: [],
      recommended_lock_window: { start: '09:00', end: '11:00', reason: 'Deep work' },
    });
    expect(invalid.success).toBe(false);

    const validPlan = {
      detected_language: 'mixed' as const,
      cleaned_transcript: 'عايز أخلص تصميم الـ API الصبح وبعدها أراجع الإيميلات',
      daily_highlight: {
        title: 'تصميم API الطبقة الأساسية',
        estimated_minutes: 90,
        block_type: 'deep_work' as const,
        suggested_start_time: '09:30',
      },
      secondary_tasks: [
        {
          title: 'مراجعة الإيميلات والرسائل',
          estimated_minutes: 30,
          block_type: 'shallow_work' as const,
          suggested_start_time: '13:00',
        },
      ],
      backlog: [{ title: 'تحديث التوثيق', estimated_minutes: 25, priority: 'low' as const }],
      recommended_lock_window: {
        start: '09:30',
        end: '11:00',
        reason: 'Protect morning deep work block',
      },
    };

    const setRes = useVoicePlanStore.getState().setDraftPlan(validPlan);
    expect(setRes.ok).toBe(true);
    expect(useVoicePlanStore.getState().status).toBe('preview');

    const applied = await useVoicePlanStore.getState().applyDraftPlan('2026-11-23');
    expect(applied).toBe(true);

    expect(useTaskStore.getState().getHighlight()?.title).toBe(
      'تصميم API الطبقة الأساسية',
    );
    expect(useTaskStore.getState().getSecondaryTasks()).toHaveLength(1);
    expect(useTaskStore.getState().getBacklogTasks()).toHaveLength(1);
    expect(useTimelineStore.getState().blocks).toHaveLength(2);
    expect(syncedPayloads.length).toBeGreaterThanOrEqual(1);
    expect(useVoicePlanStore.getState().recentSessions[0]?.applied).toBe(true);
  });
});
