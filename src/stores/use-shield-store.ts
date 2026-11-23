import { create } from 'zustand';
import {
  deleteShieldRule,
  insertUsageEvent,
  listShieldRules,
  listUsageEventsSince,
  summarizeUsageEvents,
  upsertShieldRule,
  type DailyShieldSummary,
  type ShieldRule,
  type UsageEvent,
} from '@/data/db';
import { getKVStore, KV_KEYS } from '@/data/storage/kv-store';
import {
  DEFAULT_PERMISSION_STATUS,
  drainPendingNativeEvents,
  getBlockedNodesConfig,
  getNativeDailyUsageStats,
  getNativePermissionStatus,
  mapNativeEventToUsageType,
  syncShieldStateToNative,
  type NativeAppUsageStat,
  type NativeShieldEvent,
  type NativeShieldPermissionStatus,
  type NativeShieldSyncPayload,
} from '@/data/sync/native-shield-bridge';
import { createId } from '@/utils/id';
import { DEFAULT_WAKE_TIME, getTodayIso, isValidHHMM } from '@/utils/time';
import { useThemeStore } from './use-theme-store';

export interface ShieldState {
  rules: ShieldRule[];
  todayEvents: UsageEvent[];
  summary: DailyShieldSummary;
  permissions: NativeShieldPermissionStatus;
  dailyUsageStats: NativeAppUsageStat[];
  strictModeEnabled: boolean;
  strictModeUntilTs: number | null;
  blockDateTimeTamper: boolean;
  focusLockUntilTs: number | null;
  allowedWindowStart: string | null;
  allowedWindowEnd: string | null;
  grayscaleInDeepWork: boolean;
  hasPinConfigured: boolean;
  lastSyncedAt: number | null;
  hydrateShield: () => void;
  refreshPermissions: () => Promise<NativeShieldPermissionStatus>;
  refreshDailyUsageStats: (dateIso?: string) => Promise<NativeAppUsageStat[]>;
  drainNativeEvents: () => Promise<number>;
  upsertRule: (rule: ShieldRule) => Promise<void>;
  toggleRule: (packageName: string, isEnabled: boolean) => Promise<void>;
  removeRule: (packageName: string) => Promise<void>;
  setStrictMode: (enabled: boolean, untilTs?: number | null) => Promise<void>;
  setBlockDateTimeTamper: (enabled: boolean) => Promise<void>;
  setFocusLock: (untilTs: number | null) => Promise<void>;
  setAllowedScrollWindow: (
    start: string | null,
    end: string | null,
  ) => Promise<boolean>;
  setGrayscaleInDeepWork: (enabled: boolean) => Promise<void>;
  setHasPinConfigured: (configured: boolean) => Promise<void>;
  ingestNativeEvent: (event: NativeShieldEvent) => UsageEvent;
  buildNativePayload: () => NativeShieldSyncPayload;
  syncToNative: () => Promise<{ persistedToKV: boolean; syncedToNative: boolean }>;
}

const EMPTY_SUMMARY: DailyShieldSummary = {
  opens: 0,
  frictionCancels: 0,
  reelsBlocked: 0,
  sessionsExpired: 0,
  totalDurationSec: 0,
};

function startOfTodayTimestamp(): number {
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  return now.getTime();
}

export const useShieldStore = create<ShieldState>((set, get) => ({
  rules: [],
  todayEvents: [],
  summary: EMPTY_SUMMARY,
  permissions: DEFAULT_PERMISSION_STATUS,
  dailyUsageStats: [],
  strictModeEnabled: false,
  strictModeUntilTs: null,
  blockDateTimeTamper: false,
  focusLockUntilTs: null,
  allowedWindowStart: null,
  allowedWindowEnd: null,
  grayscaleInDeepWork: false,
  hasPinConfigured: false,
  lastSyncedAt: null,

  hydrateShield: () => {
    const kv = getKVStore();
    const rules = listShieldRules();
    const todayEvents = listUsageEventsSince(startOfTodayTimestamp());
    const summary = summarizeUsageEvents(todayEvents);

    set({
      rules,
      todayEvents,
      summary,
      strictModeEnabled: kv.getBoolean(KV_KEYS.STRICT_MODE_ENABLED) ?? false,
      strictModeUntilTs: kv.getNumber(KV_KEYS.STRICT_MODE_UNTIL_TS) ?? null,
      blockDateTimeTamper:
        kv.getBoolean(KV_KEYS.STRICT_BLOCK_DATETIME) ?? false,
      focusLockUntilTs: kv.getNumber(KV_KEYS.FOCUS_LOCK_UNTIL_TS) ?? null,
      allowedWindowStart: kv.getString(KV_KEYS.ALLOWED_SCROLL_START) ?? null,
      allowedWindowEnd: kv.getString(KV_KEYS.ALLOWED_SCROLL_END) ?? null,
      grayscaleInDeepWork:
        kv.getBoolean(KV_KEYS.GRAYSCALE_IN_DEEP_WORK) ?? false,
    });
  },

  refreshPermissions: async () => {
    const permissions = await getNativePermissionStatus();
    set({ permissions });
    return permissions;
  },

  refreshDailyUsageStats: async (dateIso = getTodayIso()) => {
    const stats = await getNativeDailyUsageStats(dateIso);
    set({ dailyUsageStats: stats });
    return stats;
  },

  drainNativeEvents: async () => {
    const pending = await drainPendingNativeEvents();
    if (pending.length === 0) {
      return 0;
    }

    for (const ev of pending) {
      insertUsageEvent({
        id: ev.id && ev.id.trim().length > 0 ? ev.id : createId('evt'),
        package_name: ev.packageName,
        event_type: mapNativeEventToUsageType(ev.type),
        duration_sec: ev.durationSec,
        timestamp: ev.timestamp,
      });
    }

    const todayEvents = listUsageEventsSince(startOfTodayTimestamp());
    set({
      todayEvents,
      summary: summarizeUsageEvents(todayEvents),
    });

    return pending.length;
  },

  buildNativePayload: () => {
    const kv = getKVStore();
    const state = get();
    const language = useThemeStore.getState().language;

    return {
      schemaVersion: 1,
      syncedAt: Date.now(),
      language,
      rules: state.rules,
      strictModeEnabled: state.strictModeEnabled,
      strictModeUntilTs: state.strictModeUntilTs,
      blockDateTimeTamper: state.blockDateTimeTamper,
      focusLockUntilTs: state.focusLockUntilTs,
      first60Enabled: kv.getBoolean(KV_KEYS.FIRST_60_ENABLED) ?? true,
      wakeTime: kv.getString(KV_KEYS.WAKE_TIME) ?? DEFAULT_WAKE_TIME,
      first60UnlockedDate: kv.getString(KV_KEYS.FIRST_60_UNLOCKED_DATE) ?? null,
      allowedWindowStart: state.allowedWindowStart,
      allowedWindowEnd: state.allowedWindowEnd,
      grayscaleInDeepWork: state.grayscaleInDeepWork,
      hasPinConfigured: state.hasPinConfigured,
      blockedNodes: getBlockedNodesConfig(),
    };
  },

  syncToNative: async () => {
    const payload = get().buildNativePayload();
    const res = await syncShieldStateToNative(payload);
    set({ lastSyncedAt: payload.syncedAt });
    return res;
  },

  upsertRule: async (rule) => {
    upsertShieldRule(rule);
    set({ rules: listShieldRules() });
    await get().syncToNative();
  },

  toggleRule: async (packageName, isEnabled) => {
    const target = get().rules.find((r) => r.package_name === packageName);
    if (!target) {
      return;
    }
    upsertShieldRule({ ...target, is_enabled: isEnabled });
    set({ rules: listShieldRules() });
    await get().syncToNative();
  },

  removeRule: async (packageName) => {
    const removed = deleteShieldRule(packageName);
    if (removed) {
      set({ rules: listShieldRules() });
      await get().syncToNative();
    }
  },

  setStrictMode: async (enabled, untilTs = null) => {
    const kv = getKVStore();
    kv.set(KV_KEYS.STRICT_MODE_ENABLED, enabled);
    if (untilTs !== null) {
      kv.set(KV_KEYS.STRICT_MODE_UNTIL_TS, untilTs);
    } else {
      kv.remove(KV_KEYS.STRICT_MODE_UNTIL_TS);
    }
    set({ strictModeEnabled: enabled, strictModeUntilTs: untilTs });
    await get().syncToNative();
  },

  setBlockDateTimeTamper: async (enabled) => {
    getKVStore().set(KV_KEYS.STRICT_BLOCK_DATETIME, enabled);
    set({ blockDateTimeTamper: enabled });
    await get().syncToNative();
  },

  setFocusLock: async (untilTs) => {
    const kv = getKVStore();
    if (untilTs !== null) {
      kv.set(KV_KEYS.FOCUS_LOCK_UNTIL_TS, untilTs);
    } else {
      kv.remove(KV_KEYS.FOCUS_LOCK_UNTIL_TS);
    }
    set({ focusLockUntilTs: untilTs });
    await get().syncToNative();
  },

  setAllowedScrollWindow: async (start, end) => {
    if (start !== null && !isValidHHMM(start)) {
      return false;
    }
    if (end !== null && !isValidHHMM(end)) {
      return false;
    }
    const kv = getKVStore();
    if (start && end) {
      kv.set(KV_KEYS.ALLOWED_SCROLL_START, start);
      kv.set(KV_KEYS.ALLOWED_SCROLL_END, end);
      set({ allowedWindowStart: start, allowedWindowEnd: end });
    } else {
      kv.remove(KV_KEYS.ALLOWED_SCROLL_START);
      kv.remove(KV_KEYS.ALLOWED_SCROLL_END);
      set({ allowedWindowStart: null, allowedWindowEnd: null });
    }
    await get().syncToNative();
    return true;
  },

  setGrayscaleInDeepWork: async (enabled) => {
    getKVStore().set(KV_KEYS.GRAYSCALE_IN_DEEP_WORK, enabled);
    set({ grayscaleInDeepWork: enabled });
    await get().syncToNative();
  },

  setHasPinConfigured: async (configured) => {
    set({ hasPinConfigured: configured });
    await get().syncToNative();
  },

  ingestNativeEvent: (event) => {
    const inserted = insertUsageEvent({
      id: event.id && event.id.trim().length > 0 ? event.id : createId('evt'),
      package_name: event.packageName,
      event_type: mapNativeEventToUsageType(event.type),
      duration_sec: event.durationSec,
      timestamp: event.timestamp,
    });

    const todayEvents = listUsageEventsSince(startOfTodayTimestamp());
    set({
      todayEvents,
      summary: summarizeUsageEvents(todayEvents),
    });

    return inserted;
  },
}));
