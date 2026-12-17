// =============================================================================
// utils/timezone.ts — zona horaria del navegador frente a la de la cuenta (Q-11)
// =============================================================================
// Decisión de Leo: la zona la fija el CLIENTE. El servidor interpreta con `Settings.timezone` la fecha
// límite sin hora (23:59), el tope de `reminderAt` y la importación de Moodle; si no coincide con la del
// navegador, lo que la persona ve y lo que calcula el servidor se desfasan. Por eso, al abrir la app se
// compara y, si difieren, se envía `PUT /api/settings { timezone }`.
// Funciones puras: no leen `Intl` ni hacen peticiones; reciben las dos zonas.
// -----------------------------------------------------------------------------

// Forma de un nombre IANA («America/Guayaquil», «UTC», «Etc/GMT+5»). No prueba que exista, solo descarta
// basura obvia (vacío, espacios, símbolos) antes de mandarla al servidor.
const IANA_SHAPE = /^[A-Za-z][A-Za-z0-9_+-]*(\/[A-Za-z0-9_+-]+)*$/

export function isPlausibleTimeZone(zone: string | null | undefined): zone is string {
  return typeof zone === 'string' && zone.length <= 64 && IANA_SHAPE.test(zone)
}

// Qué enviar al servidor: `{ timezone }` si hay que sincronizar, o `null` si no hace falta
// (misma zona, o el navegador no informó una zona usable).
export function timezonePatch(browserZone: string | null | undefined, accountZone: string): { timezone: string } | null {
  if (!isPlausibleTimeZone(browserZone)) return null
  return browserZone === accountZone ? null : { timezone: browserZone }
}
