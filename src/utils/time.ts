export const HH_MM_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

export const DEFAULT_WAKE_TIME = '07:00';
export const DEFAULT_SLEEP_TIME = '23:00';
export const BUFFER_RATIO = 0.2;
export const MINUTES_PER_DAY = 24 * 60;

export function getTodayIso(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function isValidHHMM(value: string): boolean {
  return HH_MM_REGEX.test(value);
}

/**
 * Parses an "HH:mm" string into minutes since midnight [0..1439].
 * Throws if malformed.
 */
export function parseHHMMToMinutes(value: string): number {
  const match = HH_MM_REGEX.exec(value);
  if (!match) {
    throw new Error(`Invalid HH:mm time format: "${value}"`);
  }
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  return hours * 60 + minutes;
}

export function formatMinutesToHHMM(totalMinutes: number): string {
  const normalized =
    ((Math.floor(totalMinutes) % MINUTES_PER_DAY) + MINUTES_PER_DAY) %
    MINUTES_PER_DAY;
  const hours = Math.floor(normalized / 60);
  const minutes = normalized % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

/**
 * Computes total waking minutes between wakeTime and sleepTime.
 * Supports overnight schedules (e.g. wake 08:00, sleep 01:00 -> 17h = 1020m).
 * If wake === sleep, falls back to 16h (960m) to avoid zero-division bugs.
 */
export function calculateWakingMinutes(
  wakeTime: string,
  sleepTime: string,
): number {
  const wake = parseHHMMToMinutes(wakeTime);
  const sleep = parseHHMMToMinutes(sleepTime);
  if (wake === sleep) {
    return 16 * 60;
  }
  if (sleep > wake) {
    return sleep - wake;
  }
  return MINUTES_PER_DAY - wake + sleep;
}

export function calculateBlockDurationMinutes(
  startTime: string,
  endTime: string,
): number {
  const start = parseHHMMToMinutes(startTime);
  const end = parseHHMMToMinutes(endTime);
  if (end === start) {
    return 0;
  }
  return end > start ? end - start : MINUTES_PER_DAY - start + end;
}

export interface BufferMetrics {
  wakingMinutes: number;
  requiredBufferMinutes: number;
  maxSchedulableMinutes: number;
  scheduledMinutes: number;
  remainingSchedulableMinutes: number;
  remainingBufferMinutes: number;
  actualBufferRatio: number;
  isOverpacked: boolean;
}

/**
 * 20% Buffer Engine calculation:
 * Reserves 20% of waking hours as unscheduled recovery/buffer capacity.
 * Flags `isOverpacked = true` whenever scheduled work exceeds 80% of waking hours.
 */
export function calculateBufferMetrics(
  wakeTime: string,
  sleepTime: string,
  scheduledWorkMinutes: number,
): BufferMetrics {
  const safeScheduled = Math.max(0, Math.round(scheduledWorkMinutes));
  const wakingMinutes = calculateWakingMinutes(wakeTime, sleepTime);
  const requiredBufferMinutes = Math.ceil(wakingMinutes * BUFFER_RATIO);
  const maxSchedulableMinutes = Math.max(
    0,
    wakingMinutes - requiredBufferMinutes,
  );
  const remainingSchedulableMinutes = maxSchedulableMinutes - safeScheduled;
  const remainingBufferMinutes = Math.max(0, wakingMinutes - safeScheduled);
  const actualBufferRatio =
    wakingMinutes > 0 ? remainingBufferMinutes / wakingMinutes : 0;

  return {
    wakingMinutes,
    requiredBufferMinutes,
    maxSchedulableMinutes,
    scheduledMinutes: safeScheduled,
    remainingSchedulableMinutes,
    remainingBufferMinutes,
    actualBufferRatio,
    isOverpacked: safeScheduled > maxSchedulableMinutes,
  };
}

/**
 * Checks if current time is inside the First-60-Minutes window after wakeTime.
 */
export function isWithinFirst60Minutes(
  wakeTime: string,
  now: Date = new Date(),
): boolean {
  const wakeMin = parseHHMMToMinutes(wakeTime);
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const elapsed = (nowMin - wakeMin + MINUTES_PER_DAY) % MINUTES_PER_DAY;
  return elapsed >= 0 && elapsed < 60;
}
