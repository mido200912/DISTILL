import { DatabaseSync } from 'node:sqlite';
import type { DatabaseAdapter, SQLiteBindValue } from './schema';

/**
 * In-memory SQLite adapter backed by Node 24's built-in `node:sqlite`.
 * Runs genuine SQLite queries, CHECK constraints, foreign keys, and PRAGMAs in tests.
 */
export function createTestSQLiteAdapter(): DatabaseAdapter & { close(): void } {
  const sqlite = new DatabaseSync(':memory:');

  return {
    execSync(source: string): void {
      sqlite.exec(source);
    },
    runSync(source: string, ...params: SQLiteBindValue[]) {
      const stmt = sqlite.prepare(source);
      const res = stmt.run(...params);
      return {
        changes: Number(res.changes),
        lastInsertRowId: Number(res.lastInsertRowid),
      };
    },
    getFirstSync<T>(source: string, ...params: SQLiteBindValue[]): T | null {
      const stmt = sqlite.prepare(source);
      const row = stmt.get(...params);
      return (row as T | undefined) ?? null;
    },
    getAllSync<T>(source: string, ...params: SQLiteBindValue[]): T[] {
      const stmt = sqlite.prepare(source);
      return stmt.all(...params) as T[];
    },
    withTransactionSync(task: () => void): void {
      sqlite.exec('BEGIN TRANSACTION;');
      try {
        task();
        sqlite.exec('COMMIT;');
      } catch (err) {
        sqlite.exec('ROLLBACK;');
        throw err;
      }
    },
    close(): void {
      sqlite.close();
    },
  };
}
