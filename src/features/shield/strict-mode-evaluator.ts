export type StrictTamperReason =
  | 'APP_INFO_OR_UNINSTALL'
  | 'ACCESSIBILITY_REVOKE'
  | 'PERMISSION_REVOKE'
  | 'DATE_TIME_TAMPER';

export interface StrictGuardState {
  strictModeEnabled: boolean;
  strictModeUntilTs: number | null;
  focusLockUntilTs: number | null;
  blockDateTimeTamper: boolean;
}

const SETTINGS_OR_INSTALLER_PACKAGES = new Set([
  'com.android.settings',
  'com.google.android.packageinstaller',
  'com.android.packageinstaller',
  'com.samsung.android.packageinstaller',
  'com.miui.securitycenter',
]);

const DISTILL_IDENTIFIERS = [
  'com.distill.app',
  'distill',
  'reelsblockeraccessibilityservice',
];

const DATE_TIME_HINTS = ['datetimesettings', 'dateandtime', 'zonepicker'];
const ACCESSIBILITY_HINTS = ['accessibility', 'إمكانية الوصول'];
const PERMISSION_REVOKE_HINTS = [
  'usage',
  'overlay',
  'draw over',
  'appear on top',
  'display over',
  'الظهور فوق',
  'إحصاءات الاستخدام',
];
const APP_INFO_OR_UNINSTALL_HINTS = [
  'uninstall',
  'force stop',
  'app info',
  'installedappdetails',
  'uninstalleractivity',
  'إلغاء التثبيت',
  'إيقاف إجباري',
  'معلومات التطبيق',
];

export function isStrictModeCurrentlyActive(
  state: StrictGuardState,
  nowMs: number = Date.now(),
): boolean {
  if (state.focusLockUntilTs !== null && state.focusLockUntilTs > nowMs) {
    return true;
  }
  if (!state.strictModeEnabled) {
    return false;
  }
  return state.strictModeUntilTs === null || state.strictModeUntilTs > nowMs;
}

/**
 * Pure TypeScript mirror of Kotlin `StrictModeGuard.detectTamperAttempt`.
 * Guarantees anti-bricking: general Settings (Wi-Fi, Bluetooth, Battery, Calls,
 * Emergency, or managing unrelated apps) ALWAYS return `null`.
 */
export function detectStrictTamperAttempt(params: {
  packageName: string;
  className?: string | null;
  structuralHints: string[];
  state: StrictGuardState;
  nowMs?: number;
}): StrictTamperReason | null {
  const nowMs = params.nowMs ?? Date.now();
  if (!isStrictModeCurrentlyActive(params.state, nowMs)) {
    return null;
  }
  if (!SETTINGS_OR_INSTALLER_PACKAGES.has(params.packageName)) {
    return null;
  }

  const combined = `${params.className ?? ''} ${params.structuralHints.join(' ')}`.toLowerCase();

  if (
    params.state.blockDateTimeTamper &&
    DATE_TIME_HINTS.some((h) => combined.includes(h))
  ) {
    return 'DATE_TIME_TAMPER';
  }

  const targetsDistill = DISTILL_IDENTIFIERS.some((id) => combined.includes(id));
  if (!targetsDistill) {
    return null;
  }

  if (ACCESSIBILITY_HINTS.some((h) => combined.includes(h))) {
    return 'ACCESSIBILITY_REVOKE';
  }
  if (PERMISSION_REVOKE_HINTS.some((h) => combined.includes(h))) {
    return 'PERMISSION_REVOKE';
  }
  if (
    params.packageName.includes('packageinstaller') ||
    APP_INFO_OR_UNINSTALL_HINTS.some((h) => combined.includes(h))
  ) {
    return 'APP_INFO_OR_UNINSTALL';
  }

  return null;
}
