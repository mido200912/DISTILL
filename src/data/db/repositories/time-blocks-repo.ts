import { getDatabase } from '../client';
import type { DatabaseAdapter, TimeBlock, TimeBlockType } from '../schema';

export interface CreateTimeBlockInput {
  id: string;
  date_iso: string;
  type: TimeBlockType;
  start_time: string;
  end_time: string;
  linked_task_id?: string | null;
}

export function listTimeBlocksByDate(
  dateIso: string,
  db: DatabaseAdapter = getDatabase(),
): TimeBlock[] {
  return db.getAllSync<TimeBlock>(
    `SELECT id, date_iso, type, start_time, end_time, linked_task_id
     FROM time_blocks
     WHERE date_iso = ?
     ORDER BY start_time ASC`,
    dateIso,
  );
}

export function insertTimeBlock(
  input: CreateTimeBlockInput,
  db: DatabaseAdapter = getDatabase(),
): TimeBlock {
  const block: TimeBlock = {
    id: input.id,
    date_iso: input.date_iso,
    type: input.type,
    start_time: input.start_time,
    end_time: input.end_time,
    linked_task_id: input.linked_task_id ?? null,
  };

  db.runSync(
    `INSERT INTO time_blocks (id, date_iso, type, start_time, end_time, linked_task_id)
     VALUES (?, ?, ?, ?, ?, ?)`,
    block.id,
    block.date_iso,
    block.type,
    block.start_time,
    block.end_time,
    block.linked_task_id,
  );

  return block;
}

export function updateTimeBlock(
  id: string,
  patch: Partial<Omit<TimeBlock, 'id' | 'date_iso'>>,
  db: DatabaseAdapter = getDatabase(),
): TimeBlock | null {
  const existing = db.getFirstSync<TimeBlock>(
    `SELECT id, date_iso, type, start_time, end_time, linked_task_id
     FROM time_blocks
     WHERE id = ?`,
    id,
  );
  if (!existing) {
    return null;
  }

  const next: TimeBlock = {
    ...existing,
    type: patch.type ?? existing.type,
    start_time: patch.start_time ?? existing.start_time,
    end_time: patch.end_time ?? existing.end_time,
    linked_task_id:
      patch.linked_task_id !== undefined
        ? patch.linked_task_id
        : existing.linked_task_id,
  };

  db.runSync(
    `UPDATE time_blocks
     SET type = ?, start_time = ?, end_time = ?, linked_task_id = ?
     WHERE id = ?`,
    next.type,
    next.start_time,
    next.end_time,
    next.linked_task_id,
    id,
  );

  return next;
}

export function deleteTimeBlock(
  id: string,
  db: DatabaseAdapter = getDatabase(),
): boolean {
  const res = db.runSync('DELETE FROM time_blocks WHERE id = ?', id);
  return res.changes > 0;
}

export function clearTimeBlocksForDate(
  dateIso: string,
  db: DatabaseAdapter = getDatabase(),
): void {
  db.runSync('DELETE FROM time_blocks WHERE date_iso = ?', dateIso);
}
