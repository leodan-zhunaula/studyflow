import type { ReviewChange, ReviewChangeField, ReviewItem } from '../api/review'
import type { Subject, Task } from '../types'
import { formatTimeOfDay, parseDateKey, toDateKey } from './date'

// =============================================================================
// utils/reviewView.ts — cómo se CUENTAN los avisos de Revisión (lógica pura)
// =============================================================================
// Todo lo que decide qué texto o qué orden verá la persona vive aquí, sin React,
// para poder probarlo con cualquier fecha. Las pantallas (components/moodle/) solo
// pintan lo que estas funciones devuelven.
// -----------------------------------------------------------------------------

export type ReviewTab = 'missing' | 'duplicate' | 'changed' | 'subject'

export const REVIEW_TABS: Array<{ id: ReviewTab; label: string }> = [
  { id: 'missing', label: 'Ya no está en Moodle' },
  { id: 'duplicate', label: 'Posible duplicado' },
  { id: 'changed', label: 'Cambió en Moodle' },
  { id: 'subject', label: 'Materias' },
]

// Reparte los avisos en subpestañas. Los `returned` («volvió a Moodle») van en «Ya no
// está en Moodle» y cuentan ahí (contrato § 2.5), y dentro de la pestaña salen PRIMERO:
// son los que ya conservaste y más probablemente quieres vincular de nuevo.
export function groupReviewItems(items: ReviewItem[]): Record<ReviewTab, ReviewItem[]> {
  const groups: Record<ReviewTab, ReviewItem[]> = { missing: [], duplicate: [], changed: [], subject: [] }
  for (const item of items) {
    if (item.type === 'returned') groups.missing.unshift(item)
    else groups[item.type].push(item)
  }
  // `unshift` invierte el orden de los returned entre sí: los reordenamos del más antiguo al más nuevo.
  const returned = groups.missing.filter((i) => i.type === 'returned').sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  const rest = groups.missing.filter((i) => i.type !== 'returned')
  groups.missing = [...returned, ...rest]
  return groups
}

export function countReviewItems(items: ReviewItem[]): Record<ReviewTab, number> {
  const g = groupReviewItems(items)
  return { missing: g.missing.length, duplicate: g.duplicate.length, changed: g.changed.length, subject: g.subject.length }
}

// ---------- Fechas relativas ("hoy 15:58", "ayer 09:12", "el 10 dic") ----------

const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
const WEEKDAYS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb']

function localTime(iso: string): string {
  const d = new Date(iso)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

function dayDiff(iso: string, now: Date): number {
  const a = new Date(iso)
  const start = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
  return Math.round((start(now) - start(a)) / 86_400_000)
}

// «hoy 15:58» · «ayer 09:12» · «el 10 dic» (más de un día atrás)
export function describeMoment(iso: string, now: Date, timeFormat: '24h' | '12h' = '24h'): string {
  const days = dayDiff(iso, now)
  const time = formatTimeOfDay(localTime(iso), timeFormat)
  if (days <= 0) return `hoy ${time}`
  if (days === 1) return `ayer ${time}`
  const d = new Date(iso)
  return `el ${d.getDate()} ${MONTHS[d.getMonth()]}`
}

// «hoy» · «mañana» · «en 3 días» · «ya venció» para el borrado automático.
export function describeAutoDelete(autoDeleteAt: string, now: Date): string {
  const days = -dayDiff(autoDeleteAt, now)
  if (new Date(autoDeleteAt).getTime() <= now.getTime()) return 'se borra ahora'
  if (days <= 0) return 'se borra hoy'
  if (days === 1) return 'se borra mañana'
  return `se borra en ${days} días`
}

// ¿Se borra en menos de 24 h? Sirve para el aviso naranja de la pantalla 38.
export function isAutoDeleteSoon(autoDeleteAt: string | null, now: Date): boolean {
  if (!autoDeleteAt) return false
  const ms = new Date(autoDeleteAt).getTime() - now.getTime()
  return ms <= 86_400_000
}

// «Mié 17 dic» desde 'AAAA-MM-DD' (sin año si es el actual, con año si no).
export function formatShortDate(dateKey: string, now: Date): string {
  const d = parseDateKey(dateKey)
  const base = `${WEEKDAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`
  return d.getFullYear() === now.getFullYear() ? base : `${base} ${d.getFullYear()}`
}

// «vencía el 18 dic» (sin día de la semana) para la línea de una tarjeta.
export function describeDue(dueDate: string | null, now: Date): string {
  if (!dueDate) return 'sin fecha'
  const d = parseDateKey(dueDate)
  const text = `${d.getDate()} ${MONTHS[d.getMonth()]}${d.getFullYear() === now.getFullYear() ? '' : ` ${d.getFullYear()}`}`
  return toDateKey(d) < toDateKey(now) ? `venció el ${text}` : `vence el ${text}`
}

// ---------- Cambios («changed») ----------

export const CHANGE_FIELD_LABEL: Record<ReviewChangeField, string> = {
  title: 'Título',
  description: 'Descripción',
  dueDate: 'Fecha',
  dueTime: 'Hora',
  subjectId: 'Materia',
}

// Texto de un valor antes/después. Las fechas se escriben como «Mié 17 dic», las hora
// según el formato elegido, la materia por su nombre (la API manda su id) y lo vacío como «(vacía)».
export function formatChangeValue(change: ReviewChange, value: string | null, subjects: Subject[], now: Date, timeFormat: '24h' | '12h'): string {
  if (value === null || value === '') return change.field === 'subjectId' ? 'Sin materia' : '(vacío)'
  if (change.field === 'dueDate') return formatShortDate(value, now)
  if (change.field === 'dueTime') return formatTimeOfDay(value, timeFormat)
  if (change.field === 'subjectId') return subjects.find((s) => s.id === value)?.name ?? 'Otra materia'
  return value
}

// La API no manda «Estado»: Moodle nunca cambia `completed`. Si la tarea está
// completada, la pantalla 24 lo recuerda como una fila más («Completada → Sigue completada»).
export function includesCompletedRow(task: Task | undefined): boolean {
  return task?.completed === true
}

// ---------- Duplicados ----------

export interface DuplicateChoice {
  label: string
  keepTaskId: string
  primary: boolean
}

// Los dos botones de «quedarse con una». Lo normal es una importada de Moodle y una creada por la
// persona: «Quedarme con la mía» y «Quedarme con la de Moodle» (esta es la primaria: es lo que
// Moodle manda). Si las dos son del mismo origen no hay «mía» ni «de Moodle»: se nombran por el título.
export function duplicateChoices(a: Task, b: Task): DuplicateChoice[] {
  const moodle = a.source === 'moodle' ? a : b.source === 'moodle' ? b : null
  const mine = a.source === 'manual' ? a : b.source === 'manual' ? b : null
  if (moodle && mine && moodle.id !== mine.id) {
    return [
      { label: 'Quedarme con la mía', keepTaskId: mine.id, primary: false },
      { label: 'Quedarme con la de Moodle', keepTaskId: moodle.id, primary: true },
    ]
  }
  const short = (t: Task) => (t.title.length > 28 ? `${t.title.slice(0, 27)}…` : t.title)
  return [
    { label: `Quedarme con «${short(a)}»`, keepTaskId: a.id, primary: false },
    { label: `Quedarme con «${short(b)}»`, keepTaskId: b.id, primary: false },
  ]
}

// Ordena el par para pintarlo: primero la de Moodle (columna izquierda de Figma).
export function orderDuplicatePair(a: Task, b: Task): [Task, Task] {
  if (a.source !== 'moodle' && b.source === 'moodle') return [b, a]
  return [a, b]
}

export function duplicateRoleLabel(task: Task): string {
  return task.source === 'moodle' ? 'Importada de Moodle' : 'Creada por ti'
}

// «13 dic a las 15:58» (para «se borrará el 13 dic a las 15:58 si no la conservas»).
export function describeDeadline(iso: string, timeFormat: '24h' | '12h' = '24h'): string {
  const d = new Date(iso)
  return `${d.getDate()} ${MONTHS[d.getMonth()]} a las ${formatTimeOfDay(localTime(iso), timeFormat)}`
}

// Frase que se anuncia a un lector de pantalla al resolver un aviso.
export function describeResolution(action: string, title: string): string {
  switch (action) {
    case 'keep':
      return `Conservaste «${title}». Ahora es una tarea normal.`
    case 'discard':
      return `Descartaste «${title}». Se borró y no se volverá a importar.`
    case 'keepBoth':
      return 'Mantuviste las dos tareas.'
    case 'keepOne':
      return `Te quedaste con «${title}».`
    case 'acceptMoodle':
      return `Aceptaste lo de Moodle en «${title}».`
    case 'keepMine':
      return `Mantuviste tu versión de «${title}».`
    case 'relink':
      return `«${title}» volvió a vincularse con Moodle.`
    case 'keepSeparate':
      return `«${title}» queda separada de Moodle.`
    case 'rename':
      return `Guardaste el nombre de «${title}».`
    case 'merge':
      return `Fusionaste «${title}» con tu materia.`
    case 'keepSeparateSubject':
      return `Mantuviste separada la materia «${title}».`
    default:
      return 'Aviso resuelto.'
  }
}

// Subtítulo de la cabecera de Moodle (pantallas 07, 36 y 37).
export function describeMoodleSubtitle(
  connection: { configured: boolean; domain: string | null; lastSyncAt: string | null; lastSyncEvents: number | null; lastError: { at: string } | null } | null,
  now: Date,
  timeFormat: '24h' | '12h' = '24h',
): string {
  if (!connection) return 'Cargando el estado de la conexión...'
  if (!connection.configured) return 'Sin conectar · importa tus entregas desde el calendario del campus'
  const events = connection.lastSyncEvents !== null ? ` · ${connection.lastSyncEvents} ${connection.lastSyncEvents === 1 ? 'evento' : 'eventos'}` : ''
  const domain = connection.domain ? ` · ${connection.domain}` : ''
  if (connection.lastError) {
    const ok = connection.lastSyncAt ? `Última sincronización correcta: ${describeMoment(connection.lastSyncAt, now, timeFormat)}` : 'Aún sin sincronización correcta'
    return `${ok} · falló ${describeMoment(connection.lastError.at, now, timeFormat)}`
  }
  if (!connection.lastSyncAt) return `Conectado${domain} · aún no has sincronizado`
  return `Última sincronización: ${describeMoment(connection.lastSyncAt, now, timeFormat)}${events}${domain}`
}
