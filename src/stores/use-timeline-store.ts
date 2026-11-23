import { create } from 'zustand';
import {
  deleteTimeBlock,
  insertTimeBlock,
  listTimeBlocksByDate,
  updateTimeBlock,
  type TimeBlock,
  type TimeBlockType,
} from '@/data/db';
import { getKVStore, KV_KEYS } from '@/data/storage/kv-store';
import { createId } from '@/utils/id';
import {
  calculateBlockDurationMinutes,
  calculateBufferMetrics,
  DEFAULT_SLEEP_TIME,
  DEFAULT_WAKE_TIME,
  getTodayIso,
  isValidHHMM,
  isWithinFirst60Minutes,
  type BufferMetrics,
} from '@/utils/time';

export interface TimelineState {
  activeDateIso: string;
  wakeTime: string;
  sleepTime: string;
  first60Enabled: boolean;
  first60UnlockedDate: string | null;
  blocks: TimeBlock[];
  bufferMetrics: BufferMetrics;
  activeFocusTaskId: string | null;
  focusStartedAt: number | null;
  hydrateSchedule: (dateIso?: string) => void;
  setWakeSleepSchedule: (wakeTime: string, sleepTime: string) => boolean;
  setFirst60Enabled: (enabled: boolean) => void;
  unlockFirst60ForDate: (dateIso?: string) => void;
  isFirst60ShieldActive: (now?: Date) => boolean;
  addTimeBlock: (params: {
    type: TimeBlockType;
    start_time: string;
    end_time: string;
    linked_task_id?: string | null;
    date_iso?: string;
  }) => TimeBlock | null;
  editTimeBlock: (
    id: string,
    patch: Partial<Omit<TimeBlock, 'id' | 'date_iso'>>,
  ) => TimeBlock | null;
  removeTimeBlock: (id: string) => boolean;
  startFocusSession: (taskId: string) => void;
  stopFocusSession: () => void;
}

function sumWorkBlockMinutes(blocks: TimeBlock[]): number {
  return blocks.reduce((total, block) => {
    if (block.type === 'buffer') {
      return total;
    }
    return total + calculateBlockDurationMinutes(block.start_time, block.end_time);
  }, 0);
}

function computeMetrics(
  wakeTime: string,
  sleepTime: string,
  blocks: TimeBlock[],
): BufferMetrics {
  return calculateBufferMetrics(wakeTime, sleepTime, sumWorkBlockMinutes(blocks));
}

export const useTimelineStore = create<TimelineState>((set, get) => ({
  activeDateIso: getTodayIso(),
  wakeTime: DEFAULT_WAKE_TIME,
  sleepTime: DEFAULT_SLEEP_TIME,
  first60Enabled: true,
  first60UnlockedDate: null,
  blocks: [],
  bufferMetrics: calculateBufferMetrics(DEFAULT_WAKE_TIME, DEFAULT_SLEEP_TIME, 0),
  activeFocusTaskId: null,
  focusStartedAt: null,

  hydrateSchedule: (dateIso = get().activeDateIso) => {
    const kv = getKVStore();
    const savedWake = kv.getString(KV_KEYS.WAKE_TIME);
    const savedSleep = kv.getString(KV_KEYS.SLEEP_TIME);
    const wakeTime = savedWake && isValidHHMM(savedWake) ? savedWake : DEFAULT_WAKE_TIME;
    const sleepTime = savedSleep && isValidHHMM(savedSleep) ? savedSleep : DEFAULT_SLEEP_TIME;
    const first60Enabled = kv.getBoolean(KV_KEYS.FIRST_60_ENABLED) ?? true;
    const first60UnlockedDate =
      kv.getString(KV_KEYS.FIRST_60_UNLOCKED_DATE) ?? null;

    const blocks = listTimeBlocksByDate(dateIso);
    set({
      activeDateIso: dateIso,
      wakeTime,
      sleepTime,
      first60Enabled,
      first60UnlockedDate,
      blocks,
      bufferMetrics: computeMetrics(wakeTime, sleepTime, blocks),
    });
  },

  setWakeSleepSchedule: (wakeTime, sleepTime) => {
    if (!isValidHHMM(wakeTime) || !isValidHHMM(sleepTime)) {
      return false;
    }
    const kv = getKVStore();
    kv.set(KV_KEYS.WAKE_TIME, wakeTime);
    kv.set(KV_KEYS.SLEEP_TIME, sleepTime);

    const blocks = get().blocks;
    set({
      wakeTime,
      sleepTime,
      bufferMetrics: computeMetrics(wakeTime, sleepTime, blocks),
    });
    return true;
  },

  setFirst60Enabled: (enabled) => {
    getKVStore().set(KV_KEYS.FIRST_60_ENABLED, enabled);
    set({ first60Enabled: enabled });
  },

  unlockFirst60ForDate: (dateIso = getTodayIso()) => {
    getKVStore().set(KV_KEYS.FIRST_60_UNLOCKED_DATE, dateIso);
    set({ first60UnlockedDate: dateIso });
  },

  isFirst60ShieldActive: (now = new Date()) => {
    const { first60Enabled, wakeTime, first60UnlockedDate } = get();
    if (!first60Enabled) {
      return false;
    }
    const todayIso = getTodayIso(now);
    if (first60UnlockedDate === todayIso) {
      return false;
    }
    return isWithinFirst60Minutes(wakeTime, now);
  },

  addTimeBlock: (params) => {
    if (!isValidHHMM(params.start_time) || !isValidHHMM(params.end_time)) {
      return null;
    }
    const dateIso = params.date_iso ?? get().activeDateIso;
    const created = insertTimeBlock({
      id: createId('blk'),
      date_iso: dateIso,
      type: params.type,
      start_time: params.start_time,
      end_time: params.end_time,
      linked_task_id: params.linked_task_id ?? null,
    });

    if (dateIso === get().activeDateIso) {
      const blocks = listTimeBlocksByDate(dateIso);
      set({
        blocks,
        bufferMetrics: computeMetrics(get().wakeTime, get().sleepTime, blocks),
      });
    }
    return created;
  },

  editTimeBlock: (id, patch) => {
    if (patch.start_time && !isValidHHMM(patch.start_time)) {
      return null;
    }
    if (patch.end_time && !isValidHHMM(patch.end_time)) {
      return null;
    }
    const updated = updateTimeBlock(id, patch);
    if (!updated) {
      return null;
    }
    const blocks = listTimeBlocksByDate(get().activeDateIso);
    set({
      blocks,
      bufferMetrics: computeMetrics(get().wakeTime, get().sleepTime, blocks),
    });
    return updated;
  },

  removeTimeBlock: (id) => {
    const deleted = deleteTimeBlock(id);
    if (deleted) {
      const blocks = listTimeBlocksByDate(get().activeDateIso);
      set({
        blocks,
        bufferMetrics: computeMetrics(get().wakeTime, get().sleepTime, blocks),
      });
    }
    return deleted;
  },

  startFocusSession: (taskId) => {
    set({ activeFocusTaskId: taskId, focusStartedAt: Date.now() });
  },

  stopFocusSession: () => {
    set({ activeFocusTaskId: null, focusStartedAt: null });
  },
}));
