import type { Settings } from '../settings/types'

// =============================================================================
// utils/settingsRules.ts — reglas de validación de los ajustes (contrato § 3.4)
// =============================================================================
// Son las MISMAS reglas que aplica el backend en PUT /api/settings. Se validan
// también aquí para avisar junto al campo, sin esperar al servidor (el servidor
// sigue siendo quien manda: si responde 400, se muestra su mensaje).
// Función pura: devuelve el texto del error o null si todo está bien.
// -----------------------------------------------------------------------------

export const MIN_AUTO_DELETE_DAYS = 3

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/

export function isValidTime(value: string): boolean {
  return TIME_RE.test(value)
}

export function validateSettings(patch: Partial<Settings>, current: Settings): string | null {
  const merged = { ...current, ...patch }

  if (merged.missingTaskMode === 'autoDelete') {
    const days = merged.autoDeleteDays
    if (days === null || !Number.isInteger(days) || days < MIN_AUTO_DELETE_DAYS) {
      return `Para borrar solas las tareas que ya no están en Moodle, indica al menos ${MIN_AUTO_DELETE_DAYS} días.`
    }
  }

  if (patch.timezone !== undefined) {
    const known = typeof Intl.supportedValuesOf === 'function' ? Intl.supportedValuesOf('timeZone') : [patch.timezone]
    if (!known.includes(patch.timezone) && patch.timezone !== 'America/Guayaquil') return 'Esa zona horaria no existe.'
  }

  if (patch.reminderOffsets !== undefined) {
    if (patch.reminderOffsets.length === 0) return 'Elige al menos un momento para recibir el recordatorio.'
    if (patch.reminderOffsets.some((minutes) => !Number.isInteger(minutes) || minutes < 0)) return 'Los minutos de antelación no pueden ser negativos.'
  }

  const delivery = merged.reminderDelivery
  if (delivery.mode === 'fixedTime') {
    if (!isValidTime(delivery.time)) return 'La hora debe tener el formato HH:MM.'
  } else {
    if (!isValidTime(delivery.from) || !isValidTime(delivery.to)) return 'Las horas de la ventana deben tener el formato HH:MM.'
    if (delivery.from >= delivery.to) return 'La ventana horaria debe empezar antes de terminar.'
  }

  return null
}
