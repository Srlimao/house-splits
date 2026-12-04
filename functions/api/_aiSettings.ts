import type { AppEnv } from './_auth';

export const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash';
export const FALLBACK_GEMINI_MODEL = 'gemini-2.0-flash';

export interface ResolvedAiConfig {
  model: string;
  apiKey: string;
  hasApiKey: boolean;
  keySource: 'database' | 'env' | 'none';
}

export function isValidModelId(model: unknown): boolean {
  return typeof model === 'string' && /^[A-Za-z0-9][A-Za-z0-9._-]{1,100}$/.test(model.trim());
}

export async function ensureSystemSettingsTable(db: D1Database): Promise<void> {
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS system_settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at TEXT DEFAULT (datetime('now'))
      )`
    )
    .run();
}

export async function getAiConfig(env: AppEnv): Promise<ResolvedAiConfig> {
  let dbModel = '';
  let dbKey = '';

  if (env.DB) {
    try {
      const { results } = await env.DB.prepare(
        "SELECT key, value FROM system_settings WHERE key IN ('gemini_model', 'gemini_api_key')"
      ).all<{ key: string; value: string }>();

      for (const row of results || []) {
        if (row.key === 'gemini_model' && isValidModelId(row.value)) {
          dbModel = row.value.trim();
        } else if (row.key === 'gemini_api_key' && typeof row.value === 'string') {
          dbKey = row.value.trim();
        }
      }
    } catch {
      // Table may not exist yet in local/fresh DBs; fall back cleanly
    }
  }

  const envKey = (env.GEMINI_API_KEY || '').trim();
  const apiKey = dbKey || envKey;
  const keySource: 'database' | 'env' | 'none' = dbKey ? 'database' : envKey ? 'env' : 'none';

  return {
    model: dbModel || DEFAULT_GEMINI_MODEL,
    apiKey,
    hasApiKey: Boolean(apiKey),
    keySource,
  };
}

export async function setSystemSetting(db: D1Database, key: string, value: string): Promise<void> {
  await ensureSystemSettingsTable(db);
  await db
    .prepare(
      `INSERT INTO system_settings (key, value, updated_at)
       VALUES (?, ?, datetime('now'))
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`
    )
    .bind(key, value)
    .run();
}

export async function deleteSystemSetting(db: D1Database, key: string): Promise<void> {
  await ensureSystemSettingsTable(db);
  await db.prepare('DELETE FROM system_settings WHERE key = ?').bind(key).run();
}
