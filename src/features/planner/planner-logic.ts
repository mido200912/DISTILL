import type { Task, TimeBlock } from '@/data/db/schema';
import {
  calculateBlockDurationMinutes,
  calculateBufferMetrics,
  type BufferMetrics,
} from '@/utils/time';

export interface DailyTimelineSummary {
  deepMinutes: number;
  shallowMinutes: number;
  bufferMetrics: BufferMetrics;
  scheduledRatio: number;
  deepRatio: number;
  shallowRatio: number;
  bufferRatio: number;
}

/**
 * Combines persisted TimeBlocks with active (highlight + secondary) tasks
 * that do not yet have a dedicated TimeBlock, so the 3-Block Timeline and
 * 20% Buffer Engine always reflect real planned workload without double-counting.
 */
export function buildDailyTimelineSummary(
  tasks: Task[],
  blocks: TimeBlock[],
  wakeTime: string,
  sleepTime: string,
): DailyTimelineSummary {
  let deepMinutes = 0;
  let shallowMinutes = 0;

  const linkedTaskIds = new Set<string>();
  for (const block of blocks) {
    if (block.linked_task_id) {
      linkedTaskIds.add(block.linked_task_id);
    }
    if (block.type === 'buffer') {
      continue;
    }
    const mins = calculateBlockDurationMinutes(block.start_time, block.end_time);
    if (block.type === 'deep') {
      deepMinutes += mins;
    } else {
      shallowMinutes += mins;
    }
  }

  for (const task of tasks) {
    if (task.role === 'backlog' || linkedTaskIds.has(task.id)) {
      continue;
    }
    if (task.block_type === 'deep') {
      deepMinutes += task.estimated_minutes;
    } else {
      shallowMinutes += task.estimated_minutes;
    }
  }

  const totalScheduled = deepMinutes + shallowMinutes;
  const bufferMetrics = calculateBufferMetrics(
    wakeTime,
    sleepTime,
    totalScheduled,
  );

  const waking = Math.max(1, bufferMetrics.wakingMinutes);
  const deepRatio = Math.min(1, deepMinutes / waking);
  const shallowRatio = Math.min(Math.max(0, 1 - deepRatio), shallowMinutes / waking);
  const scheduledRatio = Math.min(1, totalScheduled / waking);
  const bufferRatio = Math.max(0, 1 - scheduledRatio);

  return {
    deepMinutes,
    shallowMinutes,
    bufferMetrics,
    scheduledRatio,
    deepRatio,
    shallowRatio,
    bufferRatio,
  };
}

export type FocusMode = 'pomodoro' | 'stopwatch';
export type PomodoroPresetKey = '25_5' | '50_10';
export type FocusPhase = 'work' | 'break';
export type FocusStatus = 'idle' | 'running' | 'paused' | 'completed';

export interface PomodoroPreset {
  key: PomodoroPresetKey;
  label: string;
  workSeconds: number;
  breakSeconds: number;
}

export const POMODORO_PRESETS: Record<PomodoroPresetKey, PomodoroPreset> = {
  '25_5': {
    key: '25_5',
    label: '25 / 5',
    workSeconds: 25 * 60,
    breakSeconds: 5 * 60,
  },
  '50_10': {
    key: '50_10',
    label: '50 / 10',
    workSeconds: 50 * 60,
    breakSeconds: 10 * 60,
  },
};

export interface FocusTimerState {
  mode: FocusMode;
  preset: PomodoroPresetKey;
  phase: FocusPhase;
  status: FocusStatus;
  elapsedSeconds: number;
  remainingSeconds: number;
  totalFocusedSeconds: number;
  completedWorkCycles: number;
}

export function createFocusTimerState(
  mode: FocusMode = 'pomodoro',
  preset: PomodoroPresetKey = '25_5',
): FocusTimerState {
  const workSeconds = POMODORO_PRESETS[preset].workSeconds;
  return {
    mode,
    preset,
    phase: 'work',
    status: 'idle',
    elapsedSeconds: 0,
    remainingSeconds: mode === 'pomodoro' ? workSeconds : 0,
    totalFocusedSeconds: 0,
    completedWorkCycles: 0,
  };
}

export function startOrResumeFocusTimer(
  state: FocusTimerState,
): FocusTimerState {
  if (state.status === 'running') {
    return state;
  }
  if (state.status === 'completed') {
    const fresh = createFocusTimerState(state.mode, state.preset);
    return {
      ...fresh,
      status: 'running',
      totalFocusedSeconds: state.totalFocusedSeconds,
      completedWorkCycles: state.completedWorkCycles,
    };
  }
  return { ...state, status: 'running' };
}

export function pauseFocusTimer(state: FocusTimerState): FocusTimerState {
  if (state.status !== 'running') {
    return state;
  }
  return { ...state, status: 'paused' };
}

export function finishFocusTimer(state: FocusTimerState): FocusTimerState {
  return { ...state, status: 'completed' };
}

export function switchFocusMode(
  state: FocusTimerState,
  mode: FocusMode,
): FocusTimerState {
  return createFocusTimerState(mode, state.preset);
}

export function selectPomodoroPreset(
  state: FocusTimerState,
  preset: PomodoroPresetKey,
): FocusTimerState {
  return createFocusTimerState(state.mode, preset);
}

export interface FocusTickResult {
  next: FocusTimerState;
  phaseChanged: boolean;
  cycleCompleted: boolean;
}

export function tickFocusTimer(
  state: FocusTimerState,
  deltaSeconds: number = 1,
): FocusTickResult {
  if (state.status !== 'running' || deltaSeconds <= 0) {
    return { next: state, phaseChanged: false, cycleCompleted: false };
  }

  const step = Math.floor(deltaSeconds);

  if (state.mode === 'stopwatch') {
    return {
      next: {
        ...state,
        elapsedSeconds: state.elapsedSeconds + step,
        totalFocusedSeconds: state.totalFocusedSeconds + step,
      },
      phaseChanged: false,
      cycleCompleted: false,
    };
  }

  const preset = POMODORO_PRESETS[state.preset];
  const nextRemaining = Math.max(0, state.remainingSeconds - step);
  const focusedDelta = state.phase === 'work' ? step : 0;

  if (nextRemaining > 0) {
    return {
      next: {
        ...state,
        elapsedSeconds: state.elapsedSeconds + step,
        remainingSeconds: nextRemaining,
        totalFocusedSeconds: state.totalFocusedSeconds + focusedDelta,
      },
      phaseChanged: false,
      cycleCompleted: false,
    };
  }

  // Phase reached 0: transition work -> break or break -> completed
  if (state.phase === 'work') {
    return {
      next: {
        ...state,
        phase: 'break',
        elapsedSeconds: 0,
        remainingSeconds: preset.breakSeconds,
        totalFocusedSeconds: state.totalFocusedSeconds + focusedDelta,
        completedWorkCycles: state.completedWorkCycles + 1,
      },
      phaseChanged: true,
      cycleCompleted: true,
    };
  }

  return {
    next: {
      ...state,
      phase: 'work',
      status: 'completed',
      elapsedSeconds: 0,
      remainingSeconds: preset.workSeconds,
    },
    phaseChanged: true,
    cycleCompleted: false,
  };
}

/**
 * Returns normalized ring progress [0..1] for SVG stroke animation.
 * In Stopwatch mode, sweeps smoothly per 60-second revolution.
 */
export function getTimerProgress(state: FocusTimerState): number {
  if (state.mode === 'stopwatch') {
    return (state.elapsedSeconds % 60) / 60;
  }
  const preset = POMODORO_PRESETS[state.preset];
  const total =
    state.phase === 'work' ? preset.workSeconds : preset.breakSeconds;
  if (total <= 0) {
    return 0;
  }
  return Math.max(0, Math.min(1, 1 - state.remainingSeconds / total));
}

export function formatClockSeconds(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');
  return hours > 0 ? `${String(hours).padStart(2, '0')}:${mm}:${ss}` : `${mm}:${ss}`;
}
