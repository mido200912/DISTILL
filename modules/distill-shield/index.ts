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
    | 'ON_FRICTION_CANCELLED'
    | 'ON_STRICT_MODE_BLOCKED';
  packageName: string;
  durationSec: number;
  timestamp: number;
}

export interface NativePinVerifyResult {
  ok: boolean;
  lockedUntilMs: number | null;
  failedAttempts: number;
}

export interface DistillShieldNativeModule {
  syncShieldConfig(serializedJson: string): Promise<boolean>;
  syncPinHash(pinHash: string | null, pinSalt: string | null): Promise<boolean>;
  verifyStrictModePin(candidatePin: string): Promise<NativePinVerifyResult>;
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
