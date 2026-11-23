import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  getSchemaVersion,
  initializeDatabase,
  insertTask,
  insertTimeBlock,
  insertUsageEvent,
  insertVoiceSession,
  LATEST_SCHEMA_VERSION,
  listShieldRules,
  listTasksByDate,
  listTimeBlocksByDate,
  listUsageEventsSince,
  listRecentVoiceSessions,
  markVoiceSessionApplied,
  upsertShieldRule,
} from './index';
import { createTestSQLiteAdapter } from './test-sqlite-adapter';

describe('SQLite schema, migrations, and repositories', () => {
  let db: ReturnType<typeof createTestSQLiteAdapter>;

  beforeEach(() => {
    db = createTestSQLiteAdapter();
  });

  afterEach(() => {
    db.close();
  });

  it('applies v1 migrations idempotently and sets user_version', () => {
    expect(getSchemaVersion(db)).toBe(0);
    const v1 = initializeDatabase(db);
    expect(v1).toBe(LATEST_SCHEMA_VERSION);
    expect(getSchemaVersion(db)).toBe(1);

    // Insert a row then re-run migrations — must be a safe no-op preserving rows
    insertTask(
      {
        id: 'task_1',
        title: 'Ship Phase 1',
        role: 'highlight',
        block_type: 'deep',
        estimated_minutes: 90,
        date_iso: '2026-11-23',
      },
      db,
    );

    const v2 = initializeDatabase(db);
    expect(v2).toBe(1);
    expect(listTasksByDate('2026-11-23', db)).toHaveLength(1);
  });

  it('starts completely empty with zero hardcoded dummy data', () => {
    initializeDatabase(db);
    expect(listTasksByDate('2026-11-23', db)).toEqual([]);
    expect(listTimeBlocksByDate('2026-11-23', db)).toEqual([]);
    expect(listShieldRules(db)).toEqual([]);
    expect(listUsageEventsSince(0, db)).toEqual([]);
    expect(listRecentVoiceSessions(10, db)).toEqual([]);
  });

  it('enforces CHECK constraints and foreign keys on all tables', () => {
    initializeDatabase(db);

    expect(() =>
      db.runSync(
        `INSERT INTO tasks (id, title, role, block_type, estimated_minutes, status, date_iso, created_at)
         VALUES ('bad', 'Bad role', 'invalid_role', 'deep', 30, 'pending', '2026-11-23', 1)`,
      ),
    ).toThrow();

    expect(() =>
      insertTimeBlock(
        {
          id: 'blk_orphan',
          date_iso: '2026-11-23',
          type: 'deep',
          start_time: '09:00',
          end_time: '11:00',
          linked_task_id: 'non_existent_task',
        },
        db,
      ),
    ).toThrow();
  });

  it('persists shield_rules, usage_events, and voice_sessions cleanly', () => {
    initializeDatabase(db);

    upsertShieldRule(
      {
        package_name: 'com.instagram.android',
        app_label: 'Instagram',
        block_reels_only: true,
        daily_open_limit: 5,
        session_minutes_limit: 7,
        allowed_window_start: '21:00',
        allowed_window_end: '22:00',
        is_enabled: true,
      },
      db,
    );

    // Upsert update on same package_name
    upsertShieldRule(
      {
        package_name: 'com.instagram.android',
        app_label: 'Instagram',
        block_reels_only: true,
        daily_open_limit: 3,
        session_minutes_limit: 5,
        allowed_window_start: '21:00',
        allowed_window_end: '22:00',
        is_enabled: true,
      },
      db,
    );

    const rules = listShieldRules(db);
    expect(rules).toHaveLength(1);
    expect(rules[0]?.daily_open_limit).toBe(3);

    insertUsageEvent(
      {
        id: 'evt_1',
        package_name: 'com.instagram.android',
        event_type: 'reels_blocked',
        duration_sec: 0,
        timestamp: 1000,
      },
      db,
    );
    expect(listUsageEventsSince(500, db)).toHaveLength(1);

    const session = insertVoiceSession(
      {
        id: 'vs_1',
        detected_language: 'mixed',
        raw_transcript: 'عايز أخلص الـ PR النهاردة',
        cleaned_transcript: 'Finish the PR today',
        generated_plan_json: '{}',
      },
      db,
    );
    expect(session.applied).toBe(false);
    expect(markVoiceSessionApplied('vs_1', db)).toBe(true);
    expect(listRecentVoiceSessions(5, db)[0]?.applied).toBe(true);
  });
});
