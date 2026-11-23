import { getDatabase } from '../client';
import type {
  DatabaseAdapter,
  Task,
  TaskBlockType,
  TaskRole,
  TaskStatus,
} from '../schema';

export interface CreateTaskInput {
  id: string;
  title: string;
  role: TaskRole;
  block_type: TaskBlockType;
  estimated_minutes: number;
  start_time?: string | null;
  status?: TaskStatus;
  date_iso: string;
  created_at?: number;
}

export interface UpdateTaskPatch {
  title?: string;
  role?: TaskRole;
  block_type?: TaskBlockType;
  estimated_minutes?: number;
  start_time?: string | null;
  status?: TaskStatus;
}

export function listTasksByDate(
  dateIso: string,
  db: DatabaseAdapter = getDatabase(),
): Task[] {
  return db.getAllSync<Task>(
    `SELECT id, title, role, block_type, estimated_minutes, start_time, status, date_iso, created_at
     FROM tasks
     WHERE date_iso = ?
     ORDER BY
       CASE role
         WHEN 'highlight' THEN 0
         WHEN 'secondary' THEN 1
         ELSE 2
       END,
       created_at ASC`,
    dateIso,
  );
}

export function getTaskById(
  id: string,
  db: DatabaseAdapter = getDatabase(),
): Task | null {
  return db.getFirstSync<Task>(
    `SELECT id, title, role, block_type, estimated_minutes, start_time, status, date_iso, created_at
     FROM tasks
     WHERE id = ?`,
    id,
  );
}

export function insertTask(
  input: CreateTaskInput,
  db: DatabaseAdapter = getDatabase(),
): Task {
  const task: Task = {
    id: input.id,
    title: input.title.trim(),
    role: input.role,
    block_type: input.block_type,
    estimated_minutes: Math.max(1, Math.round(input.estimated_minutes)),
    start_time: input.start_time ?? null,
    status: input.status ?? 'pending',
    date_iso: input.date_iso,
    created_at: input.created_at ?? Date.now(),
  };

  db.runSync(
    `INSERT INTO tasks (id, title, role, block_type, estimated_minutes, start_time, status, date_iso, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    task.id,
    task.title,
    task.role,
    task.block_type,
    task.estimated_minutes,
    task.start_time,
    task.status,
    task.date_iso,
    task.created_at,
  );

  return task;
}

export function updateTask(
  id: string,
  patch: UpdateTaskPatch,
  db: DatabaseAdapter = getDatabase(),
): Task | null {
  const existing = getTaskById(id, db);
  if (!existing) {
    return null;
  }

  const next: Task = {
    ...existing,
    title: patch.title !== undefined ? patch.title.trim() : existing.title,
    role: patch.role ?? existing.role,
    block_type: patch.block_type ?? existing.block_type,
    estimated_minutes:
      patch.estimated_minutes !== undefined
        ? Math.max(1, Math.round(patch.estimated_minutes))
        : existing.estimated_minutes,
    start_time:
      patch.start_time !== undefined ? patch.start_time : existing.start_time,
    status: patch.status ?? existing.status,
  };

  db.runSync(
    `UPDATE tasks
     SET title = ?, role = ?, block_type = ?, estimated_minutes = ?, start_time = ?, status = ?
     WHERE id = ?`,
    next.title,
    next.role,
    next.block_type,
    next.estimated_minutes,
    next.start_time,
    next.status,
    id,
  );

  return next;
}

export function deleteTask(
  id: string,
  db: DatabaseAdapter = getDatabase(),
): boolean {
  const res = db.runSync('DELETE FROM tasks WHERE id = ?', id);
  return res.changes > 0;
}
