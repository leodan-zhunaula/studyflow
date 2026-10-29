// =============================================================================
// services/ical.parser.ts — Lector mínimo de calendarios iCal (.ics)
// =============================================================================
// ¿QUÉ ES iCal? Un formato de TEXTO que usan los calendarios (Google, Outlook,
// Moodle) para intercambiar eventos. Se ve así:
//
//   BEGIN:VEVENT
//   UID:1234@moodle.ejemplo.edu
//   SUMMARY:Entrega práctica 1
//   DTSTART:20261030T235900Z
//   CATEGORIES:Bases de Datos
//   END:VEVENT
//
// Cada línea es `NOMBRE[;PARAMETROS]:VALOR`. Solo implementamos lo que
// necesitamos de los eventos (VEVENT); es una función PURA (texto → datos),
// así se prueba sin red ni base de datos.
// -----------------------------------------------------------------------------

export interface IcalEvent {
  uid: string
  summary: string
  description: string
  // Valor crudo de DTSTART/DUE, p. ej. '20261030T235900Z' o '20261030'.
  start: string | null
  // CATEGORIES: en Moodle trae el nombre del curso.
  category: string | null
}

// Regla de iCal: una línea larga se "pliega" empezando la siguiente con un
// espacio o tabulador. Hay que volver a unirlas antes de leer nada.
function unfold(text: string): string[] {
  return text.replace(/\r\n/g, '\n').replace(/\n[ \t]/g, '').split('\n')
}

// Dentro de los textos, iCal escapa saltos de línea, comas, punto y coma y
// la propia barra: \n \, \; \\
function unescapeText(value: string): string {
  return value.replace(/\\([nN,;\\])/g, (_m, ch: string) => (ch === 'n' || ch === 'N' ? '\n' : ch))
}

export function parseIcal(text: string): IcalEvent[] {
  const events: IcalEvent[] = []
  let current: Record<string, string> | null = null

  for (const line of unfold(text)) {
    if (line === 'BEGIN:VEVENT') {
      current = {}
      continue
    }
    if (line === 'END:VEVENT') {
      if (current?.UID) {
        events.push({
          uid: current.UID.trim(),
          summary: unescapeText(current.SUMMARY ?? '').trim(),
          description: unescapeText(current.DESCRIPTION ?? '').trim(),
          start: current.DUE ?? current.DTSTART ?? null,
          category: current.CATEGORIES ? unescapeText(current.CATEGORIES).trim() || null : null,
        })
      }
      current = null
      continue
    }
    if (!current) continue

    const colon = line.indexOf(':')
    if (colon === -1) continue
    // El nombre termina en ';' (si hay parámetros) o en ':'.
    const name = line.slice(0, colon).split(';')[0].toUpperCase()
    // Si una propiedad se repite, nos quedamos con la primera.
    if (!(name in current)) current[name] = line.slice(colon + 1)
  }

  return events
}

// Convierte el valor de fecha de iCal en 'AAAA-MM-DD', que es lo que guarda
// Task.dueDate. Tres formas posibles:
//   '20261030'          -> fecha sin hora: se usa tal cual.
//   '20261030T235900'   -> hora "flotante" (sin zona): se usa el día tal cual.
//   '20261030T235900Z'  -> UTC: se pasa a la zona local del servidor, porque
//                          un "23:59 UTC" puede ser otro día para quien lo ve.
export function dueDateFromIcal(value: string | null): string | null {
  if (!value) return null
  const match = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?$/.exec(value.trim())
  if (!match) return null
  const [, y, mo, d, h, mi, s, utc] = match

  let year = Number(y)
  let month = Number(mo)
  let day = Number(d)

  if (utc) {
    const date = new Date(Date.UTC(year, month - 1, day, Number(h), Number(mi), Number(s)))
    year = date.getFullYear()
    month = date.getMonth() + 1
    day = date.getDate()
  }

  const result = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
  // Rechaza fechas imposibles como 20261340.
  const check = new Date(`${result}T00:00:00Z`)
  return Number.isNaN(check.getTime()) || !check.toISOString().startsWith(result) ? null : result
}

// Moodle manda la descripción en HTML (<p>, <br>, &nbsp;...). La guardamos
// como texto plano para no meter etiquetas en la base de datos ni en la pantalla.
export function htmlToText(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}
