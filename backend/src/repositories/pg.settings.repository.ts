// =============================================================================
// repositories/pg.settings.repository.ts — Ajustes en PostgreSQL
// =============================================================================

import type { Pool } from 'pg'
import {
  DEFAULT_SETTINGS,
  type MissingTaskMode,
  type NotificationChannel,
  type Priority,
  type ReminderDelivery,
  type Settings,
  type TimeFormat,
  type UpdateSettingsDTO,
  type WeekStartsOn,
} from '../types/index.js'
import type { ISettingsRepository } from './settings.repository.js'

interface SettingsRow {
  sync_on_open: boolean
  missing_task_mode: MissingTaskMode
  auto_delete_days: number | null
  auto_priority: boolean
  default_priority: Priority
  time_format: TimeFormat
  timezone: string
  week_starts_on: WeekStartsOn
  university: string
  notification_channel: NotificationChannel
  reminder_offsets: number[]
  reminder_delivery: ReminderDelivery
  overdue_daily_alert: boolean
  sync_alerts: boolean
}

const COLUMNS = `sync_on_open, missing_task_mode, auto_delete_days, auto_priority,
  default_priority, time_format, timezone, week_starts_on, university,
  notification_channel, reminder_offsets, reminder_delivery, overdue_daily_alert, sync_alerts`

function toSettings(row: SettingsRow): Settings {
  return {
    syncOnOpen: row.sync_on_open,
    missingTaskMode: row.missing_task_mode,
    autoDeleteDays: row.auto_delete_days,
    autoPriority: row.auto_priority,
    defaultPriority: row.default_priority,
    timeFormat: row.time_format,
    timezone: row.timezone,
    weekStartsOn: row.week_starts_on,
    university: row.university,
    notificationChannel: row.notification_channel,
    reminderOffsets: [...row.reminder_offsets],
    reminderDelivery: { ...row.reminder_delivery },
    overdueDailyAlert: row.overdue_daily_alert,
    syncAlerts: row.sync_alerts,
  }
}

export class PgSettingsRepository implements ISettingsRepository {
  constructor(private pool: Pool) {}

  async getByUserId(userId: string): Promise<Settings> {
    // Garantiza que la cuenta tenga una fila de ajustes con los valores por defecto.
    await this.pool.query(
      'INSERT INTO settings (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING',
      [userId],
    )
    const { rows } = await this.pool.query<SettingsRow>(
      `SELECT ${COLUMNS} FROM settings WHERE user_id = $1`,
      [userId],
    )
    return rows[0] ? toSettings(rows[0]) : { ...DEFAULT_SETTINGS }
  }

  async upsert(userId: string, updates: UpdateSettingsDTO): Promise<Settings> {
    const current = await this.getByUserId(userId)
    const next: Settings = {
      ...current,
      ...updates,
    }

    const { rows } = await this.pool.query<SettingsRow>(
      `INSERT INTO settings (
         user_id, sync_on_open, missing_task_mode, auto_delete_days, auto_priority,
         default_priority, time_format, timezone, week_starts_on, university,
         notification_channel, reminder_offsets, reminder_delivery, overdue_daily_alert, sync_alerts
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13::jsonb, $14, $15)
       ON CONFLICT (user_id) DO UPDATE SET
         sync_on_open = EXCLUDED.sync_on_open,
         missing_task_mode = EXCLUDED.missing_task_mode,
         auto_delete_days = EXCLUDED.auto_delete_days,
         auto_priority = EXCLUDED.auto_priority,
         default_priority = EXCLUDED.default_priority,
         time_format = EXCLUDED.time_format,
         timezone = EXCLUDED.timezone,
         week_starts_on = EXCLUDED.week_starts_on,
         university = EXCLUDED.university,
         notification_channel = EXCLUDED.notification_channel,
         reminder_offsets = EXCLUDED.reminder_offsets,
         reminder_delivery = EXCLUDED.reminder_delivery,
         overdue_daily_alert = EXCLUDED.overdue_daily_alert,
         sync_alerts = EXCLUDED.sync_alerts,
         updated_at = now()
       RETURNING ${COLUMNS}`,
      [
        userId,
        next.syncOnOpen,
        next.missingTaskMode,
        next.autoDeleteDays,
        next.autoPriority,
        next.defaultPriority,
        next.timeFormat,
        next.timezone,
        next.weekStartsOn,
        next.university,
        next.notificationChannel,
        next.reminderOffsets,
        JSON.stringify(next.reminderDelivery),
        next.overdueDailyAlert,
        next.syncAlerts,
      ],
    )
    return toSettings(rows[0])
  }
}
