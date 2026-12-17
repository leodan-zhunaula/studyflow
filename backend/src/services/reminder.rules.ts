// =============================================================================
// services/reminder.rules.ts — Reglas PURAS del recordatorio de una tarea (CP-010)
// =============================================================================
// Sin Express ni SQL: reciben datos y devuelven un resultado. Las usa TaskService y se prueban solas.
//   reminders  → antelaciones en minutos: enteros positivos, hasta 6 meses, máximo 10.
//   reminderAt → instante exacto del aviso. createdAt <= reminderAt <= fecha límite.
// La fecha límite es `dueDate` + `dueTime` (23:59 si no hay hora) LEÍDA EN `Settings.timezone`:
// así cliente y servidor calculan el mismo instante y no hay desfase de zona horaria.
// -----------------------------------------------------------------------------

import { zonedDateTimeToInstant } from './zoned.time.js'

export const REMINDER_MAX_MINUTES = 262_800 // 6 meses (182,5 días)
export const REMINDERS_MAX_COUNT = 10
export const DEFAULT_DEADLINE_TIME = '23:59'
const SIX_MONTHS_MS = REMINDER_MAX_MINUTES * 60_000

export type RuleResult<T> = { ok: true; value: T } | { ok: false; message: string }

// ---- reminders (number[] | null) ---------------------------------------------------------------
export function validateReminders(raw: unknown): RuleResult<number[] | null> {
  if (raw === null) return { ok: true, value: null }
  if (!Array.isArray(raw)) return { ok: false, message: "El campo 'reminders' debe ser una lista de minutos o null." }
  if (raw.length > REMINDERS_MAX_COUNT) {
    return { ok: false, message: `Puedes poner como máximo ${REMINDERS_MAX_COUNT} recordatorios.` }
  }
  for (const minutes of raw) {
    if (typeof minutes !== 'number' || !Number.isInteger(minutes) || minutes <= 0) {
      return { ok: false, message: 'Cada recordatorio debe ser un número entero de minutos mayor que 0.' }
    }
    if (minutes > REMINDER_MAX_MINUTES) {
      return { ok: false, message: `Un recordatorio puede adelantarse hasta ${REMINDER_MAX_MINUTES} minutos (6 meses).` }
    }
  }
  return { ok: true, value: [...raw] }
}

// ---- reminderAt (instante con zona) -------------------------------------------------------------
const INSTANT_FORMAT = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,9})?)?(Z|[+-]\d{2}:\d{2})$/

// Lee un instante ISO 8601 que TRAIGA zona (`Z` o `±HH:MM`). Sin zona es ambiguo → null.
export function parseInstant(value: unknown): Date | null {
  if (typeof value !== 'string') return null
  const m = INSTANT_FORMAT.exec(value)
  if (!m) return null
  const [y, mo, d, h, mi] = [m[1], m[2], m[3], m[4], m[5]].map(Number)
  const s = m[6] === undefined ? 0 : Number(m[6])
  const daysInMonth = new Date(Date.UTC(y, mo, 0)).getUTCDate()
  if (mo < 1 || mo > 12 || d < 1 || d > daysInMonth || h > 23 || mi > 59 || s > 59) return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

// Fecha límite como instante, o null si la tarea no tiene fecha.
export function deadlineOf(dueDate: string | null, dueTime: string | null, timeZone: string): Date | null {
  if (dueDate === null) return null
  return zonedDateTimeToInstant(dueDate, dueTime ?? DEFAULT_DEADLINE_TIME, timeZone)
}

export interface ReminderAtContext {
  createdAt: string
  dueDate: string | null
  dueTime: string | null
  timeZone: string
}

// Devuelve el instante normalizado en UTC (`...Z`) o el motivo del rechazo.
export function validateReminderAt(raw: unknown, ctx: ReminderAtContext): RuleResult<string | null> {
  if (raw === null) return { ok: true, value: null }
  const instant = parseInstant(raw)
  if (instant === null) {
    return {
      ok: false,
      message: "El campo 'reminderAt' debe ser una fecha y hora ISO con zona (por ejemplo 2026-12-20T20:00:00-05:00 o terminada en Z).",
    }
  }
  const created = new Date(ctx.createdAt)
  if (instant.getTime() < created.getTime()) {
    return { ok: false, message: 'El aviso no puede ser anterior a la creación de la tarea.' }
  }
  const deadline = deadlineOf(ctx.dueDate, ctx.dueTime, ctx.timeZone)
  if (deadline !== null) {
    if (instant.getTime() > deadline.getTime()) return { ok: false, message: 'El aviso no puede ser posterior a la fecha límite.' }
  } else if (instant.getTime() > created.getTime() + SIX_MONTHS_MS) {
    return { ok: false, message: 'Sin fecha límite, el aviso no puede estar a más de 6 meses de la creación de la tarea.' }
  }
  return { ok: true, value: instant.toISOString() }
}
