export type TaskRole = 'highlight' | 'secondary' | 'backlog';
export type TaskBlockType = 'deep' | 'shallow';
export type TaskStatus = 'pending' | 'in_progress' | 'done';

export interface Task {
  id: string;
  title: string;
  role: TaskRole;
  block_type: TaskBlockType;
  estimated_minutes: number;
  start_time: string | null;
  status: TaskStatus;
  date_iso: string;
  created_at: number;
}

export type TimeBlockType = 'deep' | 'shallow' | 'buffer';

export interface TimeBlock {
  id: string;
  date_iso: string;
  type: TimeBlockType;
  start_time: string;
  end_time: string;
  linked_task_id: string | null;
}

export interface ShieldRule {
  package_name: string;
  app_label: string;
  block_reels_only: boolean;
  daily_open_limit: number;
  session_minutes_limit: number;
  allowed_window_start: string | null;
  allowed_window_end: string | null;
  is_enabled: boolean;
}

export interface ShieldRuleRow {
  package_name: string;
  app_label: string;
  block_reels_only: number;
  daily_open_limit: number;
  session_minutes_limit: number;
  allowed_window_start: string | null;
  allowed_window_end: string | null;
  is_enabled: number;
}

export type UsageEventType =
  | 'open'
  | 'friction_cancel'
  | 'reels_blocked'
  | 'session_expired';

export interface UsageEvent {
  id: string;
  package_name: string;
  event_type: UsageEventType;
  duration_sec: number;
  timestamp: number;
}

export type DetectedLanguage = 'ar' | 'en' | 'mixed';

export interface VoiceSession {
  id: string;
  detected_language: DetectedLanguage;
  raw_transcript: string;
  cleaned_transcript: string;
  generated_plan_json: string;
  applied: boolean;
  created_at: number;
}

export interface VoiceSessionRow {
  id: string;
  detected_language: DetectedLanguage;
  raw_transcript: string;
  cleaned_transcript: string;
  generated_plan_json: string;
  applied: number;
  created_at: number;
}

export type SQLiteBindValue = string | number | null;

export interface DatabaseRunResult {
  changes: number;
  lastInsertRowId: number;
}

/**
 * Minimal synchronous SQLite adapter matching expo-sqlite 58's SQLiteDatabase API.
 * Allows deterministic unit testing without a native device runtime.
 */
export interface DatabaseAdapter {
  execSync(source: string): void;
  runSync(source: string, ...params: SQLiteBindValue[]): DatabaseRunResult;
  getFirstSync<T>(source: string, ...params: SQLiteBindValue[]): T | null;
  getAllSync<T>(source: string, ...params: SQLiteBindValue[]): T[];
  withTransactionSync(task: () => void): void;
}

export const LATEST_SCHEMA_VERSION = 1;

export const MIGRATION_V1_STATEMENTS: readonly string[] = [
  `CREATE TABLE IF NOT EXISTS tasks (
    id TEXT PRIMARY KEY NOT NULL,
    title TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('highlight', 'secondary', 'backlog')),
    block_type TEXT NOT NULL CHECK (block_type IN ('deep', 'shallow')),
    estimated_minutes INTEGER NOT NULL DEFAULT 30 CHECK (estimated_minutes > 0),
    start_time TEXT,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'done')),
    date_iso TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );`,
  `CREATE TABLE IF NOT EXISTS time_blocks (
    id TEXT PRIMARY KEY NOT NULL,
    date_iso TEXT NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('deep', 'shallow', 'buffer')),
    start_time TEXT NOT NULL,
    end_time TEXT NOT NULL,
    linked_task_id TEXT,
    FOREIGN KEY (linked_task_id) REFERENCES tasks(id) ON DELETE SET NULL
  );`,
  `CREATE TABLE IF NOT EXISTS shield_rules (
    package_name TEXT PRIMARY KEY NOT NULL,
    app_label TEXT NOT NULL,
    block_reels_only INTEGER NOT NULL DEFAULT 1 CHECK (block_reels_only IN (0, 1)),
    daily_open_limit INTEGER NOT NULL DEFAULT 5 CHECK (daily_open_limit >= 0),
    session_minutes_limit INTEGER NOT NULL DEFAULT 7 CHECK (session_minutes_limit >= 1),
    allowed_window_start TEXT,
    allowed_window_end TEXT,
    is_enabled INTEGER NOT NULL DEFAULT 1 CHECK (is_enabled IN (0, 1))
  );`,
  `CREATE TABLE IF NOT EXISTS usage_events (
    id TEXT PRIMARY KEY NOT NULL,
    package_name TEXT NOT NULL,
    event_type TEXT NOT NULL CHECK (event_type IN ('open', 'friction_cancel', 'reels_blocked', 'session_expired')),
    duration_sec INTEGER NOT NULL DEFAULT 0 CHECK (duration_sec >= 0),
    timestamp INTEGER NOT NULL
  );`,
  `CREATE TABLE IF NOT EXISTS voice_sessions (
    id TEXT PRIMARY KEY NOT NULL,
    detected_language TEXT NOT NULL CHECK (detected_language IN ('ar', 'en', 'mixed')),
    raw_transcript TEXT NOT NULL,
    cleaned_transcript TEXT NOT NULL,
    generated_plan_json TEXT NOT NULL,
    applied INTEGER NOT NULL DEFAULT 0 CHECK (applied IN (0, 1)),
    created_at INTEGER NOT NULL
  );`,
  `CREATE INDEX IF NOT EXISTS idx_tasks_date_role ON tasks(date_iso, role);`,
  `CREATE INDEX IF NOT EXISTS idx_time_blocks_date ON time_blocks(date_iso, start_time);`,
  `CREATE INDEX IF NOT EXISTS idx_usage_events_ts ON usage_events(timestamp DESC);`,
  `CREATE INDEX IF NOT EXISTS idx_usage_events_pkg_ts ON usage_events(package_name, timestamp DESC);`,
  `CREATE INDEX IF NOT EXISTS idx_voice_sessions_created ON voice_sessions(created_at DESC);`,
];
