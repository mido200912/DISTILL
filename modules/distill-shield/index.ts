import { requireOptionalNativeModule } from 'expo';

export interface NativeShieldPermissionStatus {
  usageAccess: boolean;
  overlay: boolean;
  accessibility: boolean;
  batteryOptimizationExempt: boolean;
}

export interface NativeAppUsageStat {
  packageName: string;
  appLabel: string;
  durationSec: number;
  openCount: number;
}

export interface InstalledLaunchableApp {
  packageName: string;
  appLabel: string;
}

export interface NativePendingShieldEvent {
  id: string;
  type:
    | 'ON_REELS_BLOCKED'
    | 'ON_SESSION_EXPIRED'
    | 'ON_FRICTION_PASSED'
    | 'ON_FRICTION_CANCELLED';
  packageName: string;
  durationSec: number;
  timestamp: number;
}

export interface DistillShieldNativeModule {
  syncShieldConfig(serializedJson: string): Promise<boolean>;
  drainPendingEvents(): Promise<NativePendingShieldEvent[]>;
  getDailyUsageStats(dateIso: string): Promise<NativeAppUsageStat[]>;
  getInstalledLaunchableApps(): Promise<InstalledLaunchableApp[]>;
  getPermissionStatus(): Promise<NativeShieldPermissionStatus>;
  startShieldService(): Promise<boolean>;
  stopShieldService(): Promise<boolean>;
  openUsageAccessSettings(): Promise<boolean>;
  openOverlaySettings(): Promise<boolean>;
  openAccessibilitySettings(): Promise<boolean>;
  openBatteryOptimizationSettings(): Promise<boolean>;
  openDigitalWellbeingOrGrayscaleSettings(): Promise<boolean>;
  addListener?(
    eventName: 'onShieldEvent',
    listener: (event: NativePendingShieldEvent) => void,
  ): { remove: () => void };
}

export const DistillShieldModule =
  requireOptionalNativeModule<DistillShieldNativeModule>('DistillShield');
