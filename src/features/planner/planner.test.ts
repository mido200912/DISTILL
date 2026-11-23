import { describe, expect, it } from 'vitest';
import type { Task, TimeBlock } from '@/data/db/schema';
import {
  buildDailyTimelineSummary,
  createFocusTimerState,
  finishFocusTimer,
  formatClockSeconds,
  getTimerProgress,
  pauseFocusTimer,
  selectPomodoroPreset,
  startOrResumeFocusTimer,
  switchFocusMode,
  tickFocusTimer,
} from './planner-logic';
import { formatDurationLabel, getPlannerCopy } from './copy';
import { detectTextDirection, getRowDirection } from '@/theme';

function makeTask(overrides: Partial<Task> & Pick<Task, 'id' | 'title' | 'role'>): Task {
  return {
    block_type: 'deep',
    estimated_minutes: 60,
    start_time: null,
    status: 'pending',
    date_iso: '2026-11-23',
    created_at: 1,
    ...overrides,
  };
}

describe('Phase 2: 3-Block Timeline & 20% Buffer Overpack Thresholds', () => {
  it('sums active tasks and unlinked time_blocks without double-counting linked tasks or backlog', () => {
    const tasks: Task[] = [
      makeTask({ id: 't1', title: 'Highlight', role: 'highlight', block_type: 'deep', estimated_minutes: 120 }),
      makeTask({ id: 't2', title: 'Secondary 1', role: 'secondary', block_type: 'shallow', estimated_minutes: 45 }),
      makeTask({ id: 't3', title: 'Parked backlog', role: 'backlog', block_type: 'shallow', estimated_minutes: 300 }),
    ];

    const blocks: TimeBlock[] = [
      // Linked to t1 (150m actual block overrides t1's 120m estimate — no double-count!)
      { id: 'b1', date_iso: '2026-11-23', type: 'deep', start_time: '09:00', end_time: '11:30', linked_task_id: 't1' },
      // Buffer block must never count as scheduled work
      { id: 'b2', date_iso: '2026-11-23', type: 'buffer', start_time: '12:00', end_time: '14:00', linked_task_id: null },
    ];

    const summary = buildDailyTimelineSummary(tasks, blocks, '07:00', '23:00');
    expect(summary.deepMinutes).toBe(150);
    expect(summary.shallowMinutes).toBe(45);
    expect(summary.bufferMetrics.scheduledMinutes).toBe(195);
    expect(summary.bufferMetrics.isOverpacked).toBe(false);
  });

  it('triggers overpack warning strictly above 80% of waking hours', () => {
    // 07:00 -> 23:00 = 960 waking minutes; 20% buffer = 192m; max schedulable = 768m
    const exactBoundary = buildDailyTimelineSummary(
      [
        makeTask({ id: 't1', title: 'Deep', role: 'highlight', block_type: 'deep', estimated_minutes: 500 }),
        makeTask({ id: 't2', title: 'Shallow', role: 'secondary', block_type: 'shallow', estimated_minutes: 268 }),
      ],
      [],
      '07:00',
      '23:00',
    );
    expect(exactBoundary.bufferMetrics.scheduledMinutes).toBe(768);
    expect(exactBoundary.bufferMetrics.isOverpacked).toBe(false);

    const overByOne = buildDailyTimelineSummary(
      [
        makeTask({ id: 't1', title: 'Deep', role: 'highlight', block_type: 'deep', estimated_minutes: 500 }),
        makeTask({ id: 't2', title: 'Shallow', role: 'secondary', block_type: 'shallow', estimated_minutes: 269 }),
      ],
      [],
      '07:00',
      '23:00',
    );
    expect(overByOne.bufferMetrics.isOverpacked).toBe(true);
    expect(overByOne.bufferMetrics.remainingSchedulableMinutes).toBe(-1);
  });
});

describe('Phase 2: Focus Timer State Machine (Pomodoro & Stopwatch)', () => {
  it('runs Pomodoro 25/5 work -> break -> completed transitions and tracks totalFocusedSeconds', () => {
    let state = createFocusTimerState('pomodoro', '25_5');
    expect(state.remainingSeconds).toBe(25 * 60);
    expect(getTimerProgress(state)).toBe(0);

    // Tick while idle is a no-op
    expect(tickFocusTimer(state, 10).next.remainingSeconds).toBe(25 * 60);

    state = startOrResumeFocusTimer(state);
    expect(state.status).toBe('running');

    const mid = tickFocusTimer(state, 15 * 60);
    expect(mid.phaseChanged).toBe(false);
    expect(mid.next.remainingSeconds).toBe(10 * 60);
    expect(getTimerProgress(mid.next)).toBeCloseTo(0.6, 5);

    // Pause preserves remaining time
    const paused = pauseFocusTimer(mid.next);
    expect(paused.status).toBe('paused');
    expect(tickFocusTimer(paused, 60).next.remainingSeconds).toBe(10 * 60);

    // Resume and finish work phase -> enters break automatically
    const resumed = startOrResumeFocusTimer(paused);
    const workEnd = tickFocusTimer(resumed, 10 * 60);
    expect(workEnd.phaseChanged).toBe(true);
    expect(workEnd.cycleCompleted).toBe(true);
    expect(workEnd.next.phase).toBe('break');
    expect(workEnd.next.remainingSeconds).toBe(5 * 60);
    expect(workEnd.next.completedWorkCycles).toBe(1);
    expect(workEnd.next.totalFocusedSeconds).toBe(25 * 60);

    // Finish break phase -> completes session without inflating focused seconds
    const breakEnd = tickFocusTimer(workEnd.next, 5 * 60);
    expect(breakEnd.phaseChanged).toBe(true);
    expect(breakEnd.next.status).toBe('completed');
    expect(breakEnd.next.totalFocusedSeconds).toBe(25 * 60);
  });

  it('supports 50/10 preset and Stopwatch mode with smooth ring revolution', () => {
    let state = selectPomodoroPreset(createFocusTimerState('pomodoro', '25_5'), '50_10');
    expect(state.remainingSeconds).toBe(50 * 60);

    state = switchFocusMode(state, 'stopwatch');
    expect(state.mode).toBe('stopwatch');
    expect(state.elapsedSeconds).toBe(0);

    state = startOrResumeFocusTimer(state);
    const ticked = tickFocusTimer(state, 75);
    expect(ticked.next.elapsedSeconds).toBe(75);
    expect(ticked.next.totalFocusedSeconds).toBe(75);
    expect(getTimerProgress(ticked.next)).toBeCloseTo(15 / 60, 5);

    const finished = finishFocusTimer(ticked.next);
    expect(finished.status).toBe('completed');
    expect(formatClockSeconds(75)).toBe('01:15');
    expect(formatClockSeconds(3665)).toBe('01:01:05');
  });
});

describe('Phase 2: Bilingual Copy & RTL Layout Mirroring', () => {
  it('provides full EN/AR planner strings, localized durations, and mirrored row directions', () => {
    expect(getPlannerCopy('en').first60Cta).toBe('Start First Step');
    expect(getPlannerCopy('ar').first60Cta).toBe('ابدأ الخطوة الأولى');

    expect(formatDurationLabel(90, 'en')).toBe('1h 30m');
    expect(formatDurationLabel(90, 'ar')).toBe('1س 30د');
    expect(formatDurationLabel(45, 'en')).toBe('45m');

    expect(getRowDirection(false)).toBe('row');
    expect(getRowDirection(true)).toBe('row-reverse');
    expect(detectTextDirection('مراجعة التصميم في Figma')).toBe('rtl');
    expect(detectTextDirection('Review Figma layout اليوم')).toBe('ltr');
  });
});
