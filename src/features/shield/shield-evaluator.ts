import type { ShieldRule } from '@/data/db/schema';
import {
  getTodayIso,
  isWithinFirst60Minutes,
  parseHHMMToMinutes,
} from '@/utils/time';

export type ShieldEnforcementDecision =
  | 'ALLOW'
  | 'SHOW_FRICTION'
  | 'HARD_BLOCK_FOCUS_LOCK'
  | 'HARD_BLOCK_FIRST_60'
  | 'HARD_BLOCK_OUTSIDE_WINDOW'
  | 'HARD_BLOCK_DAILY_LIMIT';

export interface ShieldEvaluationContext {
  focusLockUntilTs: number | null;
  first60Enabled: boolean;
  wakeTime: string;
  first60UnlockedDate: string | null;
  globalAllowedStart: string | null;
  globalAllowedEnd: string | null;
}

/**
 * Pure TypeScript mirror of Kotlin `ShieldRuleEvaluator.isWithinTimeWindow`
 * so UI previews and cross-layer Vitest suites verify identical edge cases.
 */
export function isWithinAllowedWindow(
  nowMinutes: number,
  startHHMM: string | null,
  endHHMM: string | null,
): boolean {
  if (!startHHMM || !endHHMM) {
    return true;
  }
  let start: number;
  let end: number;
  try {
    start = parseHHMMToMinutes(startHHMM);
    end = parseHHMMToMinutes(endHHMM);
  } catch {
    return true;
  }
  if (start === end) {
    return true;
  }
  return start < end
    ? nowMinutes >= start && nowMinutes < end
    : nowMinutes >= start || nowMinutes < end;
}

/**
 * Mirrors Kotlin `ShieldRuleEvaluator.evaluateAppLaunch` identically.
 */
export function evaluateShieldRuleDecision(params: {
  context: ShieldEvaluationContext;
  rule: ShieldRule;
  dailyOpensUsed: number;
  activeSessionExpiryMs: number;
  now?: Date;
}): ShieldEnforcementDecision {
  const { context, rule, dailyOpensUsed, activeSessionExpiryMs } = params;
  const now = params.now ?? new Date();
  const nowMs = now.getTime();

  if (!rule.is_enabled) {
    return 'ALLOW';
  }

  if (context.focusLockUntilTs !== null && context.focusLockUntilTs > nowMs) {
    return 'HARD_BLOCK_FOCUS_LOCK';
  }

  const todayIso = getTodayIso(now);
  if (
    context.first60Enabled &&
    context.first60UnlockedDate !== todayIso &&
    isWithinFirst60Minutes(context.wakeTime, now)
  ) {
    return 'HARD_BLOCK_FIRST_60';
  }

  const winStart = rule.allowed_window_start ?? context.globalAllowedStart;
  const winEnd = rule.allowed_window_end ?? context.globalAllowedEnd;
  if (winStart && winEnd) {
    const nowMin = now.getHours() * 60 + now.getMinutes();
    if (!isWithinAllowedWindow(nowMin, winStart, winEnd)) {
      return 'HARD_BLOCK_OUTSIDE_WINDOW';
    }
  }

  if (activeSessionExpiryMs > nowMs) {
    return 'ALLOW';
  }

  if (rule.block_reels_only && rule.daily_open_limit === 0) {
    return 'ALLOW';
  }

  if (rule.daily_open_limit > 0 && dailyOpensUsed >= rule.daily_open_limit) {
    return 'HARD_BLOCK_DAILY_LIMIT';
  }

  return 'SHOW_FRICTION';
}
