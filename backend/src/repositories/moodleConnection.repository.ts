// =============================================================================
// repositories/moodleConnection.repository.ts — Conexión Moodle (en memoria)
// =============================================================================

import type { MoodleLastError, SyncSummary } from '../types/index.js'

export interface MoodleConnectionRecord {
  encryptedUrl: string | null
  domain: string | null
  lastSyncAt: string | null
  lastSyncEvents: number | null
  lastError: MoodleLastError | null
  lastSyncSummary: SyncSummary | null
}

export interface IMoodleConnectionRepository {
  findByUserId(userId: string): Promise<MoodleConnectionRecord | null>
  saveConnection(userId: string, encryptedUrl: string, domain: string): Promise<MoodleConnectionRecord>
  deleteConnection(userId: string): Promise<void>
  recordSyncSuccess(userId: string, at: string, events: number, summary: SyncSummary): Promise<void>
  recordSyncError(userId: string, error: MoodleLastError): Promise<void>
}

function emptyRecord(): MoodleConnectionRecord {
  return {
    encryptedUrl: null,
    domain: null,
    lastSyncAt: null,
    lastSyncEvents: null,
    lastError: null,
    lastSyncSummary: null,
  }
}

function cloneRecord(record: MoodleConnectionRecord): MoodleConnectionRecord {
  return {
    ...record,
    lastError: record.lastError ? { ...record.lastError } : null,
    lastSyncSummary: record.lastSyncSummary ? { ...record.lastSyncSummary } : null,
  }
}

export class InMemoryMoodleConnectionRepository implements IMoodleConnectionRepository {
  private byUser = new Map<string, MoodleConnectionRecord>()

  async findByUserId(userId: string): Promise<MoodleConnectionRecord | null> {
    const existing = this.byUser.get(userId)
    return existing ? cloneRecord(existing) : null
  }

  async saveConnection(userId: string, encryptedUrl: string, domain: string): Promise<MoodleConnectionRecord> {
    const current = this.byUser.get(userId) ?? emptyRecord()
    const next: MoodleConnectionRecord = {
      ...current,
      encryptedUrl,
      domain,
      lastError: null,
    }
    this.byUser.set(userId, next)
    return cloneRecord(next)
  }

  async deleteConnection(userId: string): Promise<void> {
    this.byUser.delete(userId)
  }

  async recordSyncSuccess(userId: string, at: string, events: number, summary: SyncSummary): Promise<void> {
    const current = this.byUser.get(userId) ?? emptyRecord()
    this.byUser.set(userId, {
      ...current,
      lastSyncAt: at,
      lastSyncEvents: events,
      lastSyncSummary: { ...summary },
      lastError: null,
    })
  }

  async recordSyncError(userId: string, error: MoodleLastError): Promise<void> {
    const current = this.byUser.get(userId) ?? emptyRecord()
    this.byUser.set(userId, {
      ...current,
      lastError: { ...error },
    })
  }
}
