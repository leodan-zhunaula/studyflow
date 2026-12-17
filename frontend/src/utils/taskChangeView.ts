import type { TaskChange } from '../api/taskChanges'
import type { Subject } from '../types'
import { formatTimeOfDay } from './date'
import { CHANGE_FIELD_LABEL, formatShortDate } from './reviewView'

// =============================================================================
// Texto de «Mis cambios» (pantalla 26) — lógica pura y probada
// =============================================================================
// El backend manda valores crudos (`field`, `moodleValue`, `myValue`); aquí se convierten en las
// frases de Figma: «Cambiaste la fecha: Hoy 23:59 → Hoy 20:00» y «Moodle actualizó la
// descripción. Se aplicó su versión y se guardó la tuya aquí».
// -----------------------------------------------------------------------------

function valueText(change: TaskChange, value: string | null, subjects: Subject[], now: Date, timeFormat: '24h' | '12h'): string {
  if (value === null || value === '') return change.field === 'subjectId' ? 'Sin materia' : '(vacío)'
  if (change.field === 'dueDate') return formatShortDate(value, now)
  if (change.field === 'dueTime') return formatTimeOfDay(value, timeFormat)
  if (change.field === 'subjectId') return subjects.find((s) => s.id === value)?.name ?? 'Otra materia'
  return value.length > 60 ? `${value.slice(0, 57)}…` : value
}

const FIELD_NOUN: Record<TaskChange['field'], string> = {
  title: 'el título',
  description: 'la descripción',
  dueDate: 'la fecha',
  dueTime: 'la hora',
  subjectId: 'la materia',
}

// Una línea del historial.
export function describeTaskChange(change: TaskChange, subjects: Subject[], now: Date, timeFormat: '24h' | '12h'): string {
  const noun = FIELD_NOUN[change.field]
  if (change.kind === 'mine') {
    const before = valueText(change, change.moodleValue, subjects, now, timeFormat)
    const after = valueText(change, change.myValue, subjects, now, timeFormat)
    return `Cambiaste ${noun}: ${before} → ${after}.`
  }
  return `Moodle actualizó ${noun}. Se aplicó su versión y se guardó la tuya aquí.`
}

// «Hoy 10:12», «ayer 20:00» o «12 dic 15:58».
export function describeChangeMoment(iso: string, now: Date, timeFormat: '24h' | '12h'): string {
  const date = new Date(iso)
  const hora = formatTimeOfDay(`${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`, timeFormat)
  const dias = Math.round((new Date(now.toDateString()).getTime() - new Date(date.toDateString()).getTime()) / 86_400_000)
  if (dias === 0) return `Hoy ${hora}`
  if (dias === 1) return `Ayer ${hora}`
  return `${date.getDate()} ${date.toLocaleDateString('es-ES', { month: 'short' }).replace('.', '')} ${hora}`
}

// Cuántos campos distintos tienen cambios locales: lo que «Volver a mi versión» restaurará.
export function fieldsWithLocalChanges(changes: TaskChange[]): Array<TaskChange['field']> {
  return [...new Set(changes.map((c) => c.field))]
}

export function describeRevertConfirm(changes: TaskChange[]): string {
  const campos = fieldsWithLocalChanges(changes).map((f) => CHANGE_FIELD_LABEL[f].toLowerCase())
  return campos.length === 0 ? 'No hay cambios que restaurar.' : `Se restaurarán todos tus cambios a la vez: ${campos.join(', ')}.`
}

// Una VERSIÓN del historial: los campos que cambiaron juntos (misma `versionId`, contrato § 2.7).
export interface ChangeVersion {
  versionId: string
  // Momento de la versión: el más reciente de sus filas.
  changedAt: string
  changes: TaskChange[]
}

// Agrupa las filas por `versionId` conservando el orden de la API (más reciente primero): la versión
// aparece donde está su primera fila. Sin esto, editar fecha y hora a la vez se vería como DOS cambios
// separados y el contador de «Mis cambios» superaría las 10 versiones que el backend conserva (CP-008).
export function groupByVersion(changes: TaskChange[]): ChangeVersion[] {
  const versions: ChangeVersion[] = []
  const byId = new Map<string, ChangeVersion>()
  for (const change of changes) {
    let version = byId.get(change.versionId)
    if (!version) {
      version = { versionId: change.versionId, changedAt: change.changedAt, changes: [] }
      byId.set(change.versionId, version)
      versions.push(version)
    } else if (change.changedAt > version.changedAt) {
      version.changedAt = change.changedAt
    }
    version.changes.push(change)
  }
  return versions
}
