import * as SQLite from 'expo-sqlite';
import { initializeDatabase } from './migrations';
import type { DatabaseAdapter } from './schema';

export const DATABASE_NAME = 'distill.db';

let activeAdapter: DatabaseAdapter | null = null;
let initialized = false;

/**
 * Allows injecting a custom or in-memory DatabaseAdapter (e.g. in tests).
 */
export function setDatabaseAdapter(adapter: DatabaseAdapter): void {
  activeAdapter = adapter;
  initialized = false;
}

export function resetDatabaseClient(): void {
  activeAdapter = null;
  initialized = false;
}

export function getDatabase(): DatabaseAdapter {
  if (!activeAdapter) {
    activeAdapter = SQLite.openDatabaseSync(
      DATABASE_NAME,
    ) as unknown as DatabaseAdapter;
  }

  if (!initialized) {
    initializeDatabase(activeAdapter);
    initialized = true;
  }

  return activeAdapter;
}
