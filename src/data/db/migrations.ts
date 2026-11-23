import {
  LATEST_SCHEMA_VERSION,
  MIGRATION_V1_STATEMENTS,
  type DatabaseAdapter,
} from './schema';

export interface Migration {
  readonly version: number;
  readonly statements: readonly string[];
}

export const MIGRATIONS: readonly Migration[] = [
  {
    version: 1,
    statements: MIGRATION_V1_STATEMENTS,
  },
];

export function getSchemaVersion(db: DatabaseAdapter): number {
  const row = db.getFirstSync<{ user_version: number }>('PRAGMA user_version;');
  return row?.user_version ?? 0;
}

/**
 * Configures WAL + foreign keys and applies any pending schema migrations
 * inside a transaction. Safe to call multiple times (idempotent).
 */
export function initializeDatabase(db: DatabaseAdapter): number {
  db.execSync('PRAGMA journal_mode = WAL;');
  db.execSync('PRAGMA foreign_keys = ON;');

  const currentVersion = getSchemaVersion(db);
  if (currentVersion >= LATEST_SCHEMA_VERSION) {
    return currentVersion;
  }

  const pending = MIGRATIONS.filter((m) => m.version > currentVersion).sort(
    (a, b) => a.version - b.version,
  );

  let appliedVersion = currentVersion;

  for (const migration of pending) {
    db.withTransactionSync(() => {
      for (const stmt of migration.statements) {
        db.execSync(stmt);
      }
      db.execSync(`PRAGMA user_version = ${migration.version};`);
    });
    appliedVersion = migration.version;
  }

  return appliedVersion;
}
