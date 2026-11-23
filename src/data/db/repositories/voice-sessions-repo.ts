import { getDatabase } from '../client';
import type {
  DatabaseAdapter,
  DetectedLanguage,
  VoiceSession,
  VoiceSessionRow,
} from '../schema';

export interface CreateVoiceSessionInput {
  id: string;
  detected_language: DetectedLanguage;
  raw_transcript: string;
  cleaned_transcript: string;
  generated_plan_json: string;
  applied?: boolean;
  created_at?: number;
}

function mapRow(row: VoiceSessionRow): VoiceSession {
  return {
    id: row.id,
    detected_language: row.detected_language,
    raw_transcript: row.raw_transcript,
    cleaned_transcript: row.cleaned_transcript,
    generated_plan_json: row.generated_plan_json,
    applied: row.applied === 1,
    created_at: row.created_at,
  };
}

export function insertVoiceSession(
  input: CreateVoiceSessionInput,
  db: DatabaseAdapter = getDatabase(),
): VoiceSession {
  const session: VoiceSession = {
    id: input.id,
    detected_language: input.detected_language,
    raw_transcript: input.raw_transcript,
    cleaned_transcript: input.cleaned_transcript,
    generated_plan_json: input.generated_plan_json,
    applied: Boolean(input.applied ?? false),
    created_at: input.created_at ?? Date.now(),
  };

  db.runSync(
    `INSERT INTO voice_sessions (
       id, detected_language, raw_transcript, cleaned_transcript,
       generated_plan_json, applied, created_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    session.id,
    session.detected_language,
    session.raw_transcript,
    session.cleaned_transcript,
    session.generated_plan_json,
    session.applied ? 1 : 0,
    session.created_at,
  );

  return session;
}

export function markVoiceSessionApplied(
  id: string,
  db: DatabaseAdapter = getDatabase(),
): boolean {
  const res = db.runSync(
    'UPDATE voice_sessions SET applied = 1 WHERE id = ?',
    id,
  );
  return res.changes > 0;
}

export function listRecentVoiceSessions(
  limit: number = 20,
  db: DatabaseAdapter = getDatabase(),
): VoiceSession[] {
  const rows = db.getAllSync<VoiceSessionRow>(
    `SELECT id, detected_language, raw_transcript, cleaned_transcript,
            generated_plan_json, applied, created_at
     FROM voice_sessions
     ORDER BY created_at DESC
     LIMIT ?`,
    Math.max(1, Math.min(limit, 100)),
  );
  return rows.map(mapRow);
}
