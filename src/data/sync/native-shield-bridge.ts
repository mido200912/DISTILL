import { Platform } from 'react-native';
import type { ShieldRule, UsageEventType } from '@/data/db/schema';
import { getKVStore, KV_KEYS } from '@/data/storage/kv-store';
import defaultBlockedNodes from './blocked-nodes.default.json';

export const ANDROID_SHIELD_PREFS_NAME = 'distill_shield_prefs';

export interface BlockedNodeTarget {
  app_label: string;
  blocked_view_ids: string[];
  blocked_tab_ids: string[];
  blocked_content_descriptions: string[];
}

export interface BlockedNodesConfig {
  version: number;
  updated_at: string;
  targets: Record<string, BlockedNodeTarget>;
}

export interface NativeShieldSyncPayload {
  schemaVersion: 1;
  syncedAt: number;
  rules: ShieldRule[];
  strictModeEnabled: boolean;
  strictModeUntilTs: number | null;
  focusLockUntilTs: number | null;
  first60Enabled: boolean;
  wakeTime: string;
  first60UnlockedDate: string | null;
  allowedWindowStart: string | null;
  allowedWindowEnd: string | null;
  grayscaleInDeepWork: boolean;
  hasPinConfigured: boolean;
  blockedNodes: BlockedNodesConfig;
}

export type NativeShieldEventName =
  | 'ON_REELS_BLOCKED'
  | 'ON_SESSION_EXPIRED'
  | 'ON_FRICTION_PASSED'
  | 'ON_FRICTION_CANCELLED';

export interface NativeShieldEvent {
  type: NativeShieldEventName;
  packageName: string;
  durationSec: number;
  timestamp: number;
}

export function mapNativeEventToUsageType(
  eventType: NativeShieldEventName,
): UsageEventType {
  switch (eventType) {
    case 'ON_REELS_BLOCKED':
      return 'reels_blocked';
    case 'ON_SESSION_EXPIRED':
      return 'session_expired';
    case 'ON_FRICTION_CANCELLED':
      return 'friction_cancel';
    case 'ON_FRICTION_PASSED':
      return 'open';
  }
}

export interface NativeShieldModuleContract {
  syncShieldConfig(serializedJson: string): Promise<boolean> | boolean;
  syncPinHash?(pinHash: string | null, pinSalt: string | null): Promise<boolean> | boolean;
}

let injectedNativeModule: NativeShieldModuleContract | null = null;

export function setNativeShieldModule(
  moduleImpl: NativeShieldModuleContract | null,
): void {
  injectedNativeModule = moduleImpl;
}

export function getBlockedNodesConfig(): BlockedNodesConfig {
  const cached = getKVStore().getString(KV_KEYS.BLOCKED_NODES_JSON);
  if (cached) {
    try {
      const parsed = JSON.parse(cached) as BlockedNodesConfig;
      if (parsed && typeof parsed.version === 'number' && parsed.targets) {
        return parsed;
      }
    } catch {
      // Fall back to bundled defaults if cache is corrupted.
    }
  }
  return defaultBlockedNodes as BlockedNodesConfig;
}

export function cacheBlockedNodesConfig(config: BlockedNodesConfig): void {
  getKVStore().set(KV_KEYS.BLOCKED_NODES_JSON, JSON.stringify(config));
}

function resolveNativeModule(): NativeShieldModuleContract | null {
  if (injectedNativeModule) {
    return injectedNativeModule;
  }
  // Phase 4 mounts the Kotlin Expo Module `DistillShield` via requireOptionalNativeModule.
  return null;
}

/**
 * Serializes the full Shield enforcement state and pushes it immediately to:
 * 1. Local MMKV audit snapshot (survives JS crashes)
 * 2. Android SharedPreferences (`distill_shield_prefs`) via the Kotlin Native Bridge
 *    so ForegroundService, AccessibilityService, and BootCompletedReceiver stay in sync
 *    even when React Native JS is killed or the device reboots.
 */
export async function syncShieldStateToNative(
  payload: NativeShieldSyncPayload,
): Promise<{ persistedToKV: boolean; syncedToNative: boolean }> {
  const serialized = JSON.stringify(payload);
  getKVStore().set(KV_KEYS.LAST_NATIVE_SYNC_JSON, serialized);

  const nativeModule = resolveNativeModule();
  if (!nativeModule || (Platform.OS !== 'android' && !injectedNativeModule)) {
    return { persistedToKV: true, syncedToNative: false };
  }

  try {
    const ok = await nativeModule.syncShieldConfig(serialized);
    return { persistedToKV: true, syncedToNative: Boolean(ok) };
  } catch {
    return { persistedToKV: true, syncedToNative: false };
  }
}
