import { getDatabase } from '../client';
import type { DatabaseAdapter, ShieldRule, ShieldRuleRow } from '../schema';

function mapRow(row: ShieldRuleRow): ShieldRule {
  return {
    package_name: row.package_name,
    app_label: row.app_label,
    block_reels_only: row.block_reels_only === 1,
    daily_open_limit: row.daily_open_limit,
    session_minutes_limit: row.session_minutes_limit,
    allowed_window_start: row.allowed_window_start,
    allowed_window_end: row.allowed_window_end,
    is_enabled: row.is_enabled === 1,
  };
}

export function listShieldRules(
  db: DatabaseAdapter = getDatabase(),
): ShieldRule[] {
  const rows = db.getAllSync<ShieldRuleRow>(
    `SELECT package_name, app_label, block_reels_only, daily_open_limit, session_minutes_limit,
            allowed_window_start, allowed_window_end, is_enabled
     FROM shield_rules
     ORDER BY app_label ASC`,
  );
  return rows.map(mapRow);
}

export function upsertShieldRule(
  rule: ShieldRule,
  db: DatabaseAdapter = getDatabase(),
): ShieldRule {
  const normalized: ShieldRule = {
    package_name: rule.package_name.trim(),
    app_label: rule.app_label.trim(),
    block_reels_only: Boolean(rule.block_reels_only),
    daily_open_limit: Math.max(0, Math.round(rule.daily_open_limit)),
    session_minutes_limit: Math.max(1, Math.round(rule.session_minutes_limit)),
    allowed_window_start: rule.allowed_window_start ?? null,
    allowed_window_end: rule.allowed_window_end ?? null,
    is_enabled: Boolean(rule.is_enabled),
  };

  db.runSync(
    `INSERT INTO shield_rules (
       package_name, app_label, block_reels_only, daily_open_limit,
       session_minutes_limit, allowed_window_start, allowed_window_end, is_enabled
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(package_name) DO UPDATE SET
       app_label = excluded.app_label,
       block_reels_only = excluded.block_reels_only,
       daily_open_limit = excluded.daily_open_limit,
       session_minutes_limit = excluded.session_minutes_limit,
       allowed_window_start = excluded.allowed_window_start,
       allowed_window_end = excluded.allowed_window_end,
       is_enabled = excluded.is_enabled`,
    normalized.package_name,
    normalized.app_label,
    normalized.block_reels_only ? 1 : 0,
    normalized.daily_open_limit,
    normalized.session_minutes_limit,
    normalized.allowed_window_start,
    normalized.allowed_window_end,
    normalized.is_enabled ? 1 : 0,
  );

  return normalized;
}

export function deleteShieldRule(
  packageName: string,
  db: DatabaseAdapter = getDatabase(),
): boolean {
  const res = db.runSync(
    'DELETE FROM shield_rules WHERE package_name = ?',
    packageName,
  );
  return res.changes > 0;
}
