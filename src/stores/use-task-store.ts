import { create } from 'zustand';
import {
  deleteTask,
  insertTask,
  listTasksByDate,
  updateTask,
  type Task,
  type TaskBlockType,
  type TaskRole,
  type TaskStatus,
  type UpdateTaskPatch,
} from '@/data/db';
import { createId } from '@/utils/id';
import { getTodayIso } from '@/utils/time';

export const MAX_HIGHLIGHT_TASKS = 1;
export const MAX_SECONDARY_TASKS = 2;

export type TaskMutationError =
  | 'EMPTY_TITLE'
  | 'HIGHLIGHT_LIMIT_REACHED'
  | 'SECONDARY_LIMIT_REACHED'
  | 'NOT_FOUND';

export type TaskMutationResult =
  | { ok: true; task: Task }
  | { ok: false; error: TaskMutationError };

export interface AddTaskParams {
  title: string;
  role: TaskRole;
  block_type: TaskBlockType;
  estimated_minutes: number;
  start_time?: string | null;
  date_iso?: string;
  demoteExistingHighlight?: boolean;
}

export interface TaskState {
  activeDateIso: string;
  tasks: Task[];
  loadTasksForDate: (dateIso: string) => void;
  addTask: (params: AddTaskParams) => TaskMutationResult;
  editTask: (id: string, patch: UpdateTaskPatch) => TaskMutationResult;
  setTaskStatus: (id: string, status: TaskStatus) => TaskMutationResult;
  removeTask: (id: string) => boolean;
  getHighlight: () => Task | null;
  getSecondaryTasks: () => Task[];
  getBacklogTasks: () => Task[];
  isDayWon: () => boolean;
}

function validateRoleCapacity(
  tasks: Task[],
  dateIso: string,
  targetRole: TaskRole,
  excludeId?: string,
): TaskMutationError | null {
  const dayTasks = tasks.filter(
    (t) => t.date_iso === dateIso && t.id !== excludeId,
  );
  if (targetRole === 'highlight') {
    const count = dayTasks.filter((t) => t.role === 'highlight').length;
    if (count >= MAX_HIGHLIGHT_TASKS) {
      return 'HIGHLIGHT_LIMIT_REACHED';
    }
  }
  if (targetRole === 'secondary') {
    const count = dayTasks.filter((t) => t.role === 'secondary').length;
    if (count >= MAX_SECONDARY_TASKS) {
      return 'SECONDARY_LIMIT_REACHED';
    }
  }
  return null;
}

export const useTaskStore = create<TaskState>((set, get) => ({
  activeDateIso: getTodayIso(),
  tasks: [],

  loadTasksForDate: (dateIso) => {
    const tasks = listTasksByDate(dateIso);
    set({ activeDateIso: dateIso, tasks });
  },

  addTask: (params) => {
    const trimmed = params.title.trim();
    if (!trimmed) {
      return { ok: false, error: 'EMPTY_TITLE' };
    }

    const dateIso = params.date_iso ?? get().activeDateIso;
    const current = listTasksByDate(dateIso);

    if (params.role === 'highlight' && params.demoteExistingHighlight) {
      const existingHighlight = current.find((t) => t.role === 'highlight');
      if (existingHighlight) {
        updateTask(existingHighlight.id, { role: 'backlog' });
      }
    } else {
      const capacityError = validateRoleCapacity(current, dateIso, params.role);
      if (capacityError) {
        return { ok: false, error: capacityError };
      }
    }

    const created = insertTask({
      id: createId('task'),
      title: trimmed,
      role: params.role,
      block_type: params.block_type,
      estimated_minutes: params.estimated_minutes,
      start_time: params.start_time ?? null,
      date_iso: dateIso,
    });

    if (dateIso === get().activeDateIso) {
      set({ tasks: listTasksByDate(dateIso) });
    }

    return { ok: true, task: created };
  },

  editTask: (id, patch) => {
    const existing = get().tasks.find((t) => t.id === id);
    if (!existing) {
      return { ok: false, error: 'NOT_FOUND' };
    }

    if (patch.title !== undefined && !patch.title.trim()) {
      return { ok: false, error: 'EMPTY_TITLE' };
    }

    if (patch.role && patch.role !== existing.role) {
      const capacityError = validateRoleCapacity(
        get().tasks,
        existing.date_iso,
        patch.role,
        id,
      );
      if (capacityError) {
        return { ok: false, error: capacityError };
      }
    }

    const updated = updateTask(id, patch);
    if (!updated) {
      return { ok: false, error: 'NOT_FOUND' };
    }

    set({ tasks: listTasksByDate(get().activeDateIso) });
    return { ok: true, task: updated };
  },

  setTaskStatus: (id, status) => {
    return get().editTask(id, { status });
  },

  removeTask: (id) => {
    const deleted = deleteTask(id);
    if (deleted) {
      set({ tasks: listTasksByDate(get().activeDateIso) });
    }
    return deleted;
  },

  getHighlight: () =>
    get().tasks.find((t) => t.role === 'highlight') ?? null,

  getSecondaryTasks: () =>
    get().tasks.filter((t) => t.role === 'secondary'),

  getBacklogTasks: () =>
    get().tasks.filter((t) => t.role === 'backlog'),

  isDayWon: () => {
    const highlight = get().tasks.find((t) => t.role === 'highlight');
    return Boolean(highlight && highlight.status === 'done');
  },
}));
