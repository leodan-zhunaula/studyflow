// =============================================================================
// repositories/pg.moodleConnection.repository.ts — Conexión Moodle en PostgreSQL
// =============================================================================

import type { Pool } from 'pg'
import { isUuid } from '../db/pool.js'
import type { MoodleLastError, SyncSummary } from '../types/index.js'
import type { IMoodleConnectionRepository, MoodleConnectionRecord } from './moodleConnection.repository.js'

interface MoodleConnectionRow {
  encrypted_url: string | null
  domain: string | null
  last_sync_at: Date | null
  last_sync_events: number | null
  last_error: MoodleLastError | null
  last_sync_summary: SyncSummary | null
}

const COLUMNS = 'encrypted_url, domain, last_sync_at, last_sync_events, last_error, last_sync_summary'

function toRecord(row: MoodleConnectionRow): MoodleConnectionRecord {
  return {
    encryptedUrl: row.encrypted_url,
    domain: row.domain,
    lastSyncAt: row.last_sync_at ? row.last_sync_at.toISOString() : null,
    lastSyncEvents: row.last_sync_events,
    lastError: row.last_error ? { ...row.last_error } : null,
    lastSyncSummary: row.last_sync_summary ? { ...row.last_sync_summary } : null,
  }
}

export class PgMoodleConnectionRepository implements IMoodleConnectionRepository {
  constructor(private pool: Pool) {}

  async findByUserId(userId: string): Promise<MoodleConnectionRecord | null> {
    if (!isUuid(userId)) return null
    const { rows } = await this.pool.query<MoodleConnectionRow>(
      `SELECT ${COLUMNS} FROM moodle_connections WHERE user_id = $1`,
      [userId],
    )
    return rows[0] ? toRecord(rows[0]) : null
  }

  async saveConnection(userId: string, encryptedUrl: string, domain: string): Promise<MoodleConnectionRecord> {
    const { rows } = await this.pool.query<MoodleConnectionRow>(
      `INSERT INTO moodle_connections (user_id, encrypted_url, domain, last_error)
       VALUES ($1, $2, $3, NULL)
       ON CONFLICT (user_id) DO UPDATE SET
         encrypted_url = EXCLUDED.encrypted_url,
         domain = EXCLUDED.domain,
         last_error = NULL,
         updated_at = now()
       RETURNING ${COLUMNS}`,
      [userId, encryptedUrl, domain],
    )
    return toRecord(rows[0])
  }

  async deleteConnection(userId: string): Promise<void> {
    if (!isUuid(userId)) return
    await this.pool.query('DELETE FROM moodle_connections WHERE user_id = $1', [userId])
  }

  async recordSyncSuccess(userId: string, at: string, events: number, summary: SyncSummary): Promise<void> {
    if (!isUuid(userId)) return
    await this.pool.query(
      `INSERT INTO moodle_connections (user_id, last_sync_at, last_sync_events, last_sync_summary, last_error)
       VALUES ($1, $2, $3, $4::jsonb, NULL)
       ON CONFLICT (user_id) DO UPDATE SET
         last_sync_at = EXCLUDED.last_sync_at,
         last_sync_events = EXCLUDED.last_sync_events,
         last_sync_summary = EXCLUDED.last_sync_summary,
         last_error = NULL,
         updated_at = now()`,
      [userId, at, events, JSON.stringify(summary)],
    )
  }

  async recordSyncError(userId: string, error: MoodleLastError): Promise<void> {
    if (!isUuid(userId)) return
    await this.pool.query(
      `INSERT INTO moodle_connections (user_id, last_error)
       VALUES ($1, $2::jsonb)
       ON CONFLICT (user_id) DO UPDATE SET
         last_error = EXCLUDED.last_error,
         updated_at = now()`,
      [userId, JSON.stringify(error)],
    )
  }
}
