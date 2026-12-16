// schemas/settings.schema.ts — Forma del cuerpo de PUT /api/settings (contrato § 2.5)
// Es una ACTUALIZACIÓN PARCIAL: todo es opcional, pero lo que llegue debe ser válido. Los campos
// desconocidos se descartan y se informan en X-Ignored-Fields; con REJECT_UNKNOWN_FIELDS=true
// se rechazan. Los errores llevan `field` (el nombre del ajuste).
import { z } from 'zod'
import {
  VALID_MISSING_TASK_MODES,
  VALID_NOTIFICATION_CHANNELS,
  VALID_PRIORITIES,
  VALID_TIME_FORMATS,
  VALID_WEEK_STARTS_ON,
} from '../types/index.js'
import { oneOf, strictBody, text } from './common.js'

// Campos que conoce cada forma de `reminderDelivery`. Sirve para avisar (X-Ignored-Fields) de los
// sobrantes ANIDADOS; devuelve undefined si el modo no es válido (ya fallará la validación).
export function reminderDeliveryKnownFields(value: unknown): Set<string> | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return undefined
  const mode = (value as { mode?: unknown }).mode
  if (mode === 'fixedTime') return new Set(['mode', 'time'])
  if (mode === 'window') return new Set(['mode', 'from', 'to'])
  return undefined
}

const TIME_FORMAT = /^([01]\d|2[0-3]):[0-5]\d$/
export const MIN_AUTO_DELETE_DAYS = 3

export function isValidTimeZone(tz: string): boolean {
  if (!tz.trim()) return false
  try {
    Intl.DateTimeFormat(undefined, { timeZone: tz })
    return true
  } catch {
    return false
  }
}

const bool = (field: string) => z.boolean({ error: `El campo '${field}' debe ser booleano.` }).optional()
const hhmm = (message: string) => z.string({ error: message }).regex(TIME_FORMAT, { error: message })

const FIXED = "La hora de entrega ('time') debe tener formato HH:MM (00:00 a 23:59)."
const FROM = "La hora inicial ('from') debe tener formato HH:MM (00:00 a 23:59)."
const TO = "La hora final ('to') debe tener formato HH:MM (00:00 a 23:59)."

// Cuándo se entregan los recordatorios: una hora fija o una ventana (contrato § 2.5).
export const reminderDeliverySchema = z.discriminatedUnion(
  'mode',
  [
<<<<<<< HEAD
    // strictBody: ignora (por defecto) o rechaza (REJECT_UNKNOWN_FIELDS=true) los campos sobrantes, igual que el primer nivel.
=======
>>>>>>> develop
    strictBody({ mode: z.literal('fixedTime'), time: hhmm(FIXED) }),
    strictBody({ mode: z.literal('window'), from: hhmm(FROM), to: hhmm(TO) })
      .refine((v) => v.from < v.to, { error: "En la ventana de entrega, 'from' debe ser anterior a 'to'." }),
  ],
  { error: "El modo de entrega debe ser 'fixedTime' o 'window'." },
)

// Campos admitidos dentro del objeto anidado. El middleware usa esta lista para
// informar en la cabecera los extras como `reminderDelivery.extra`.
export const settingsNestedFields = {
  reminderDelivery: (value: Record<string, unknown>) => {
    if (value.mode === 'fixedTime') return ['mode', 'time']
    if (value.mode === 'window') return ['mode', 'from', 'to']
    return ['mode']
  },
} as const

const OFFSET = 'Cada antelación de recordatorio debe ser un número entero mayor o igual a 0.'
const NO_OFFSETS = 'Debes configurar al menos un recordatorio (en minutos).'

export const settingsUpdateSchema = strictBody({
  syncOnOpen: bool('syncOnOpen'),
  autoPriority: bool('autoPriority'),
  overdueDailyAlert: bool('overdueDailyAlert'),
  syncAlerts: bool('syncAlerts'),
  missingTaskMode: oneOf(VALID_MISSING_TASK_MODES, `El campo 'missingTaskMode' debe ser uno de: ${VALID_MISSING_TASK_MODES.join(', ')}.`).optional(),
  autoDeleteDays: z
    .number({ error: "El campo 'autoDeleteDays' debe ser un número entero o null." })
    .int({ error: "El campo 'autoDeleteDays' debe ser un número entero o null." })
    .min(MIN_AUTO_DELETE_DAYS, { error: `Los días de borrado automático deben ser al menos ${MIN_AUTO_DELETE_DAYS}.` })
    .nullable()
    .optional(),
  defaultPriority: oneOf(VALID_PRIORITIES, `Prioridad inválida. Debe ser una de: ${VALID_PRIORITIES.join(', ')}.`).optional(),
  timeFormat: oneOf(VALID_TIME_FORMATS, `El formato de hora debe ser uno de: ${VALID_TIME_FORMATS.join(', ')}.`).optional(),
  timezone: text('La zona horaria IANA no es válida.')
    .refine(isValidTimeZone, { error: 'La zona horaria IANA no es válida.' })
    .transform((tz) => tz.trim())
    .optional(),
  weekStartsOn: oneOf(VALID_WEEK_STARTS_ON, `El inicio de semana debe ser uno de: ${VALID_WEEK_STARTS_ON.join(', ')}.`).optional(),
  university: text("El campo 'university' debe ser texto.").transform((s) => s.trim()).optional(),
  notificationChannel: oneOf(VALID_NOTIFICATION_CHANNELS, `El canal de notificaciones debe ser uno de: ${VALID_NOTIFICATION_CHANNELS.join(', ')}.`).optional(),
  reminderOffsets: z
    .array(z.number({ error: OFFSET }).int({ error: OFFSET }).min(0, { error: OFFSET }), { error: NO_OFFSETS })
    .min(1, { error: NO_OFFSETS })
    .optional(),
  reminderDelivery: reminderDeliverySchema.optional(),
})
