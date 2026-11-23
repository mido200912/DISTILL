import { getDatabase } from '../client';
import type { DatabaseAdapter, UsageEvent, UsageEventType } from '../schema';

export interface CreateUsageEventInput {
  id: string;
  package_name: string;
  event_type: UsageEventType;
  duration_sec?: number;
  timestamp?: number;
}

export function insertUsageEvent(
  input: CreateUsageEventInput,
  db: DatabaseAdapter = getDatabase(),
): UsageEvent {
  const event: UsageEvent = {
    id: input.id,
    package_name: input.package_name,
    event_type: input.event_type,
    duration_sec: Math.max(0, Math.round(input.duration_sec ?? 0)),
    timestamp: input.timestamp ?? Date.now(),
  };

  db.runSync(
    `INSERT OR IGNORE INTO usage_events (id, package_name, event_type, duration_sec, timestamp)
     VALUES (?, ?, ?, ?, ?)`,
    event.id,
    event.package_name,
    event.event_type,
    event.duration_sec,
    event.timestamp,
  );

  return event;
}

export function listUsageEventsSince(
  sinceTimestamp: number,
  db: DatabaseAdapter = getDatabase(),
): UsageEvent[] {
  return db.getAllSync<UsageEvent>(
    `SELECT id, package_name, event_type, duration_sec, timestamp
     FROM usage_events
     WHERE timestamp >= ?
     ORDER BY timestamp DESC`,
    sinceTimestamp,
  );
}

export interface DailyShieldSummary {
  opens: number;
  frictionCancels: number;
  reelsBlocked: number;
  sessionsExpired: number;
  totalDurationSec: number;
}

export function summarizeUsageEvents(events: UsageEvent[]): DailyShieldSummary {
  return events.reduce<DailyShieldSummary>(
    (acc, ev) => {
      acc.totalDurationSec += ev.duration_sec;
      switch (ev.event_type) {
        case 'open':
          acc.opens += 1;
          break;
        case 'friction_cancel':
          acc.frictionCancels += 1;
          break;
        case 'reels_blocked':
          acc.reelsBlocked += 1;
          break;
        case 'session_expired':
          acc.sessionsExpired += 1;
          break;
      }
      return acc;
    },
    {
      opens: 0,
      frictionCancels: 0,
      reelsBlocked: 0,
      sessionsExpired: 0,
      totalDurationSec: 0,
    },
  );
}
