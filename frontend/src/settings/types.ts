import type { SyncSummary } from '../api/moodle'
import type { Priority } from '../types'

// =============================================================================
// settings/types.ts — formas EXACTAS del contrato (API_CONTRACT.md § 2.4 y § 2.5)
// =============================================================================
// Settings y MoodleConnection son `NUEVO` en el contrato: el backend todavía no
// los implementa, así que el frontend usa datos simulados (api/mocks/) con
// estas mismas formas hasta que lleguen los endpoints reales.
// -----------------------------------------------------------------------------

export type ReminderDelivery =
  | { mode: 'fixedTime'; time: string } // 'HH:MM'
  | { mode: 'window'; from: string; to: string } // from < to

export interface Settings {
  syncOnOpen: boolean
  missingTaskMode: 'keep' | 'autoDelete'
  // Obligatorio y >= 3 si el modo es 'autoDelete'; null en otro caso.
  autoDeleteDays: number | null
  autoPriority: boolean
  defaultPriority: Priority
  timeFormat: '24h' | '12h'
  timezone: string // IANA, p. ej. 'America/Guayaquil'
  weekStartsOn: 'monday' | 'sunday'
  university: string
  notificationChannel: 'inApp' | 'inAndOut'
  // Minutos antes del vencimiento; varios permitidos (p. ej. [1440, 60]).
  reminderOffsets: number[]
  reminderDelivery: ReminderDelivery
  overdueDailyAlert: boolean
  syncAlerts: boolean
}

export const DEFAULT_SETTINGS: Settings = {
  syncOnOpen: true,
  missingTaskMode: 'keep',
  autoDeleteDays: null,
  autoPriority: false,
  defaultPriority: 'medium',
  timeFormat: '24h',
  timezone: 'America/Guayaquil',
  weekStartsOn: 'monday',
  university: '',
  notificationChannel: 'inApp',
  reminderOffsets: [1440, 60],
  reminderDelivery: { mode: 'fixedTime', time: '20:00' },
  overdueDailyAlert: true,
  syncAlerts: true,
}

// Solo de lectura. NO contiene la URL: nunca sale del backend (contrato § 2.5).
export interface MoodleConnection {
  configured: boolean
  domain: string | null // solo el dominio, p. ej. 'aulavirtual.ug.edu.ec'
  lastSyncAt: string | null
  lastSyncEvents: number | null
  lastError: { message: string; at: string } | null
  // Resumen de la última sincronización CORRECTA (pantalla 07), guardado para mostrarlo
  // al abrir la página sin volver a sincronizar.
  lastSyncSummary: SyncSummary | null
  // Avisos abiertos en Revisión: total (sidebar y pestaña) y por subpestaña. Los
  // `returned` cuentan dentro de `missing`. `subject` vale 0 hasta que el backend
  // genere ese tipo (hito 4, parte pendiente).
  reviewCount: number
  reviewCounts: { missing: number; duplicate: number; changed: number; subject: number }
}
