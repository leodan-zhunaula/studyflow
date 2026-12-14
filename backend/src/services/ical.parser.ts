// =============================================================================
// services/ical.parser.ts — Lector de calendarios iCal (.ics)
// =============================================================================
// ¿QUÉ ES iCal? Un formato de TEXTO que usan los calendarios (Google, Outlook,
// Moodle) para intercambiar eventos. Se ve así:
//
//   BEGIN:VEVENT
//   UID:1234@moodle.ejemplo.edu
//   SUMMARY:Entrega práctica 1
//   DTSTART:20261030T235900Z
//   CATEGORIES:03110107_03110287_0311714
//   END:VEVENT
//
// El formato tiene muchos detalles (líneas plegadas, escapes, zonas horarias,
// fechas con y sin hora...). Para no reimplementarlos usamos la librería
// `ical.js` (de Mozilla) y aquí solo la traducimos al modelo de StudyFlow.
// Es una función PURA (texto → datos): se prueba sin red ni base de datos.
// -----------------------------------------------------------------------------

import ICAL from 'ical.js'

// Cuándo vence un evento, SIN decidir todavía en qué zona horaria se lee (eso
// depende del estudiante y lo resuelve `resolveDue`, ver moodle.time.ts):
//   date     → día completo (VALUE=DATE): no hay hora.
//   floating → fecha y hora «sin zona» (22:00 a secas): se lee tal cual.
//   instant  → un instante exacto (UTC con «Z» o con TZID): hay que convertirlo.
export type DueAt =
  | { kind: 'date'; date: string }
  | { kind: 'floating'; date: string; time: string }
  | { kind: 'instant'; instant: string }

export interface IcalEvent {
  uid: string
  summary: string
  description: string
  // Día de vencimiento 'AAAA-MM-DD' (lo que guarda Task.dueDate), o null si no hay fecha.
  dueDate: string | null
  // Vencimiento sin interpretar (CP-007). `dueDate` de arriba se calcula con la
  // zona del SERVIDOR y se conserva por compatibilidad; la sincronización usa `due`.
  due: DueAt | null
  // Inicio, fin y última modificación normalizados: ISO 8601 con hora
  // ('2026-10-31T04:30:00.000Z') o solo fecha ('2026-11-12') si el evento es de día completo.
  start: string | null
  end: string | null
  lastModified: string | null
  // Enlace de la propiedad URL, si el evento la trae.
  url: string | null
  // En Moodle, CATEGORIES identifica el curso.
  categories: string[]
}

// El texto no es un calendario iCal legible (HTML de un login, archivo cortado...).
export class IcalParseError extends Error {
  constructor() {
    super('El contenido no es un calendario iCal válido.')
    this.name = 'IcalParseError'
  }
}

const pad = (n: number, width = 2) => String(n).padStart(width, '0')

// 'AAAA-MM-DD' con los componentes del calendario tal cual.
function dateKey(time: ICAL.Time): string {
  return `${pad(time.year, 4)}-${pad(time.month)}-${pad(time.day)}`
}

// Día de vencimiento para el tablero. Dos casos:
//   - Fecha sin hora (VALUE=DATE) u hora "flotante" (sin zona): el día escrito
//     es el día; no hay nada que convertir.
//   - Hora con zona (UTC con 'Z' o TZID): se pasa a la zona local del servidor,
//     porque "23:59 UTC" puede ser otro día para quien lo ve.
function dueDateOf(time: ICAL.Time | null): string | null {
  if (!time) return null
  if (time.isDate || time.zone?.tzid === 'floating') return dateKey(time)
  const local = time.toJSDate()
  return `${pad(local.getFullYear(), 4)}-${pad(local.getMonth() + 1)}-${pad(local.getDate())}`
}

function dueAtOf(time: ICAL.Time | null): DueAt | null {
  if (!time) return null
  if (time.isDate) return { kind: 'date', date: dateKey(time) }
  if (time.zone?.tzid === 'floating') {
    return { kind: 'floating', date: dateKey(time), time: `${pad(time.hour)}:${pad(time.minute)}` }
  }
  return { kind: 'instant', instant: time.toJSDate().toISOString() }
}

function isoOf(time: ICAL.Time | null): string | null {
  if (!time) return null
  return time.isDate ? dateKey(time) : time.toJSDate().toISOString()
}

// Lee una propiedad de fecha sin lanzar: si el valor está roto, es "sin fecha".
function timeProp(vevent: ICAL.Component, name: string): ICAL.Time | null {
  try {
    const value = vevent.getFirstPropertyValue(name)
    return value instanceof ICAL.Time ? value : null
  } catch {
    return null
  }
}

function textProp(vevent: ICAL.Component, name: string): string {
  const value = vevent.getFirstPropertyValue(name)
  return typeof value === 'string' ? value.trim() : ''
}

// Devuelve los eventos (VEVENT) del calendario. Lanza IcalParseError si el
// texto no es un calendario. Los eventos sin UID se ignoran: sin identificador
// no hay forma de saber si ya se importaron.
export function parseIcal(text: string): IcalEvent[] {
  let calendar: ICAL.Component
  try {
    calendar = new ICAL.Component(ICAL.parse(text))
  } catch {
    throw new IcalParseError()
  }

  const events: IcalEvent[] = []
  for (const vevent of calendar.getAllSubcomponents('vevent')) {
    const uid = textProp(vevent, 'uid')
    if (!uid) continue

    const start = timeProp(vevent, 'dtstart')
    const end = timeProp(vevent, 'dtend')
    const categories = vevent
      .getAllProperties('categories')
      .flatMap((p) => p.getValues())
      .filter((c): c is string => typeof c === 'string')
      .map((c) => c.trim())
      .filter(Boolean)

    events.push({
      uid,
      summary: textProp(vevent, 'summary'),
      description: textProp(vevent, 'description'),
      // Sin DTSTART (raro en Moodle), el fin sirve de fecha límite.
      dueDate: dueDateOf(start ?? end),
      due: dueAtOf(start ?? end),
      start: isoOf(start),
      end: isoOf(end),
      lastModified: isoOf(timeProp(vevent, 'last-modified')),
      url: textProp(vevent, 'url') || null,
      categories,
    })
  }
  return events
}

// Moodle puede mandar la descripción en HTML (<p>, <br>, &nbsp;...). La guardamos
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
