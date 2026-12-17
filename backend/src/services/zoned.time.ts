// =============================================================================
// services/zoned.time.ts — «Hora de pared» en una zona horaria → instante (UTC)
// =============================================================================
// Una fecha y hora SIN zona («2026-12-20 23:59») no es un momento concreto: depende de dónde
// estés. Para comparar con un instante (p. ej. `reminderAt`) hay que decir en qué zona se lee.
// El backend usa `Settings.timezone`; el cliente la lee con GET /api/settings y obtiene el mismo
// instante. Función PURA (texto → fecha): `Intl.DateTimeFormat` ya conoce el horario de verano.
// -----------------------------------------------------------------------------

// Diferencia (ms) entre la hora de pared en `timeZone` y UTC, en el instante `utcMs`.
function offsetMs(utcMs: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(new Date(utcMs))
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value)
  const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'))
  return asUtc - Math.floor(utcMs / 1000) * 1000
}

// 'AAAA-MM-DD' + 'HH:MM' leídos en `timeZone` → el instante real (Date).
export function zonedDateTimeToInstant(date: string, time: string, timeZone: string): Date {
  const [y, m, d] = date.split('-').map(Number)
  const [hh, mm] = time.split(':').map(Number)
  const guess = Date.UTC(y, m - 1, d, hh, mm)
  const first = guess - offsetMs(guess, timeZone)
  // Segunda pasada: cerca de un cambio de horario el desfase de `first` puede ser otro.
  const second = guess - offsetMs(first, timeZone)
  return new Date(second)
}
