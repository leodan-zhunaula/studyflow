// schemas/task.schema.ts — Forma del cuerpo de POST /api/tasks y PUT /api/tasks/:id
// Mensajes y orden de comprobación idénticos a los que había antes (contrato § 2.1).
import { z } from 'zod'
import { VALID_PRIORITIES } from '../types/index.js'
import { oneOf, strictBody, text } from './common.js'

const DATE_FORMAT = /^\d{4}-\d{2}-\d{2}$/
// Hora 'HH:MM' de 00:00 a 23:59 (lo que envía un <input type="time">).
const TIME_FORMAT = /^([01]\d|2[0-3]):[0-5]\d$/

export function isValidDate(value: unknown): boolean {
  if (typeof value !== 'string' || !DATE_FORMAT.test(value)) return false
  // '2026-02-31' cumple el formato pero no existe: si al convertirla de vuelta no sale la misma fecha, es inválida.
  const date = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value)
}

// dueDate / dueTime admiten null o '' («sin valor») o un valor real.
const optionalDate = z.custom<string | null>((v) => v === null || v === '' || isValidDate(v), {
  error: "El campo 'dueDate' debe ser una fecha válida con formato AAAA-MM-DD.",
})
const optionalTime = z.custom<string | null>((v) => v === null || v === '' || (typeof v === 'string' && TIME_FORMAT.test(v)), {
  error: "El campo 'dueTime' debe ser una hora válida con formato HH:MM (00:00 a 23:59).",
})

// Todos los campos son opcionales aquí: si son OBLIGATORIOS lo decide cada método del servicio
// (crear exige título; actualizar no). El orden de las claves marca cuál error sale primero.
export const taskBodySchema = strictBody({
  title: text("El campo 'title' debe ser texto.").optional(),
  description: text("El campo 'description' debe ser texto.").optional(),
  subjectId: text("El campo 'subjectId' debe ser texto o null (sin materia).").nullable().optional(),
  priority: oneOf(VALID_PRIORITIES, `Prioridad inválida. Debe ser una de: ${VALID_PRIORITIES.join(', ')}`).optional(),
  completed: z.boolean({ error: "El campo 'completed' debe ser true o false." }).optional(),
  dueDate: optionalDate.optional(),
  dueTime: optionalTime.optional(),
  // CP-010. La forma básica; los topes (6 meses, createdAt <= reminderAt <= fecha límite) los aplican las
  // reglas puras de services/reminder.rules.ts, que necesitan la tarea y la zona horaria.
  reminders: z.array(z.unknown(), { error: "El campo 'reminders' debe ser una lista de minutos o null." }).nullable().optional(),
  reminderAt: z.string({ error: "El campo 'reminderAt' debe ser una fecha y hora ISO con zona o null." }).nullable().optional(),
})
