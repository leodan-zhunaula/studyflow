// =============================================================================
// services/moodle.time.ts — Fecha y hora de entrega de Moodle (CP-007)
// =============================================================================
// Moodle manda la hora como un INSTANTE en UTC («04:59 UTC»). Lo que el estudiante
// ve y lo que importa para «vencida» es la hora en SU zona horaria
// (`Settings.timezone`, por defecto America/Guayaquil, UTC−5):
//   04:59 UTC del 31 de octubre  →  23:59 del 30 de octubre en Guayaquil.
// Fíjate: el DÍA cambia. Antes de CP-007 la fecha se calculaba con la zona del
// servidor (UTC en Docker) y esa tarea quedaba un día corrida.
//
// Es una función PURA (texto → texto): se prueba sin red ni base de datos.
// `Intl.DateTimeFormat` ya conoce las zonas horarias y el horario de verano;
// no hace falta ninguna librería.
// -----------------------------------------------------------------------------

import type { DueAt } from './ical.parser.js'

// Zona por defecto (D-03, aprobado) si la guardada no es válida.
export const DEFAULT_TIMEZONE = 'America/Guayaquil'

export interface ResolvedDue {
  dueDate: string | null // 'AAAA-MM-DD'
  dueTime: string | null // 'HH:MM' (null = vence al final del día)
}

// ¿Es un nombre de zona horaria conocido? (p. ej. «America/Bogota»).
export function isValidTimeZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat('en-CA', { timeZone })
    return true
  } catch {
    return false
  }
}

export function resolveDue(due: DueAt | null, timeZone: string = DEFAULT_TIMEZONE): ResolvedDue {
  if (!due) return { dueDate: null, dueTime: null }
  if (due.kind === 'date') return { dueDate: due.date, dueTime: null } // día completo: sin hora
  if (due.kind === 'floating') return { dueDate: due.date, dueTime: due.time } // «hora de pared»: tal cual

  const zone = isValidTimeZone(timeZone) ? timeZone : DEFAULT_TIMEZONE
  // `hourCycle: 'h23'` evita que la medianoche salga como «24».
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: zone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(due.instant))
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '00'
  return { dueDate: `${get('year')}-${get('month')}-${get('day')}`, dueTime: `${get('hour')}:${get('minute')}` }
}
