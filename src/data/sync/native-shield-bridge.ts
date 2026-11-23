import { Platform } from 'react-native';
import {
  DistillShieldModule,
  type DistillShieldNativeModule,
  type InstalledLaunchableApp,
  type NativeAppUsageStat,
  type NativePendingShieldEvent,
  type NativeShieldPermissionStatus,
} from '../../../modules/distill-shield';
import type { ShieldRule, UsageEventType } from '@/data/db/schema';
import { getKVStore, KV_KEYS } from '@/data/storage/kv-store';
import defaultBlockedNodes from './blocked-nodes.default.json';

export const ANDROID_SHIELD_PREFS_NAME = 'distill_shield_prefs';

export type {
  InstalledLaunchableApp,
  NativeAppUsageStat,
  NativePendingShieldEvent,
  NativeShieldPermissionStatus,
};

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
  language?: 'en' | 'ar';
  rules: ShieldRule[];
  strictModeEnabled: boolean;
  strictModeUntilTs: number | null;
  blockDateTimeTamper?: boolean;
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
  | 'ON_FRICTION_CANCELLED'
  | 'ON_STRICT_MODE_BLOCKED';

export interface NativeShieldEvent {
  id?: string;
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
    case 'ON_STRICT_MODE_BLOCKED':
      return 'friction_cancel';
    case 'ON_FRICTION_PASSED':
      return 'open';
  }
}

export interface NativeShieldModuleContract
  extends Partial<
    Omit<DistillShieldNativeModule, 'syncShieldConfig' | 'syncPinHash'>
  > {
  syncShieldConfig(serializedJson: string): Promise<boolean> | boolean;
  syncPinHash?(
    pinHash: string | null,
    pinSalt: string | null,
  ): Promise<boolean> | boolean;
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
  if (Platform.OS === 'android' && DistillShieldModule) {
    return DistillShieldModule;
  }
  return null;
}

export function isNativeAndroidShieldAvailable(): boolean {
  return resolveNativeModule() !== null;
}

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

export async function syncPinHashToNative(
  pinHash: string | null,
  pinSalt: string | null,
): Promise<boolean> {
  const nativeModule = resolveNativeModule();
  if (!nativeModule?.syncPinHash) {
    return false;
  }
  try {
    return Boolean(await nativeModule.syncPinHash(pinHash, pinSalt));
  } catch {
    return false;
  }
}

export async function drainPendingNativeEvents(): Promise<NativeShieldEvent[]> {
  const nativeModule = resolveNativeModule();
  if (!nativeModule?.drainPendingEvents) {
    return [];
  }
  try {
    const raw = await nativeModule.drainPendingEvents();
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

export function subscribeToNativeShieldEvents(
  listener: (event: NativeShieldEvent) => void,
): () => void {
  const nativeModule = resolveNativeModule();
  if (!nativeModule?.addListener) {
    return () => {};
  }
  try {
    const sub = nativeModule.addListener('onShieldEvent', listener);
    return () => sub.remove();
  } catch {
    return () => {};
  }
}

export const DEFAULT_PERMISSION_STATUS: NativeShieldPermissionStatus = {
  usageAccess: false,
  overlay: false,
  accessibility: false,
  batteryOptimizationExempt: false,
};

export async function getNativePermissionStatus(): Promise<NativeShieldPermissionStatus> {
  const nativeModule = resolveNativeModule();
  if (!nativeModule?.getPermissionStatus) {
    return DEFAULT_PERMISSION_STATUS;
  }
  try {
    return await nativeModule.getPermissionStatus();
  } catch {
    return DEFAULT_PERMISSION_STATUS;
  }
}

export async function getNativeDailyUsageStats(
  dateIso: string,
): Promise<NativeAppUsageStat[]> {
  const nativeModule = resolveNativeModule();
  if (!nativeModule?.getDailyUsageStats) {
    return [];
  }
  try {
    const stats = await nativeModule.getDailyUsageStats(dateIso);
    return Array.isArray(stats) ? stats : [];
  } catch {
    return [];
  }
}

export async function getNativeInstalledApps(): Promise<
  InstalledLaunchableApp[]
> {
  const nativeModule = resolveNativeModule();
  if (!nativeModule?.getInstalledLaunchableApps) {
    return [];
  }
  try {
    const apps = await nativeModule.getInstalledLaunchableApps();
    return Array.isArray(apps) ? apps : [];
  } catch {
    return [];
  }
}

export async function openNativeSettings(
  target:
    | 'usageAccess'
    | 'overlay'
    | 'accessibility'
    | 'battery'
    | 'grayscale',
): Promise<boolean> {
  const nativeModule = resolveNativeModule();
  if (!nativeModule) return false;
  try {
    switch (target) {
      case 'usageAccess':
        return (await nativeModule.openUsageAccessSettings?.()) ?? false;
      case 'overlay':
        return (await nativeModule.openOverlaySettings?.()) ?? false;
      case 'accessibility':
        return (await nativeModule.openAccessibilitySettings?.()) ?? false;
      case 'battery':
        return (await nativeModule.openBatteryOptimizationSettings?.()) ?? false;
      case 'grayscale':
        return (
          (await nativeModule.openDigitalWellbeingOrGrayscaleSettings?.()) ??
          false
        );
    }
  } catch {
    return false;
  }
}
