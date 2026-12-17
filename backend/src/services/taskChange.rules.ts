// =============================================================================
// services/taskChange.rules.ts — Reglas PURAS de «Mis cambios» (hito 5, CP-008)
// =============================================================================
// Sin Express ni SQL. Trabajan con los cinco campos que Moodle y el estudiante se disputan:
// título, descripción, fecha, hora y materia. Todos se comparan como texto (o null).
//   - qué campos cambió una edición del estudiante (kind «mine»);
//   - qué campos pisó Moodle guardando la versión del estudiante (kind «moodleOverride»);
//   - qué restaura «Volver a mi versión»: los campos cuyo último valor del estudiante ya no es el actual.
// -----------------------------------------------------------------------------

import { TASK_CHANGE_FIELDS, type Task, type TaskChange, type TaskChangeField } from '../types/index.js'

export const MAX_VERSIONS_PER_TASK = 10

export type FieldValues = Record<TaskChangeField, string | null>

export function fieldValuesOf(task: Pick<Task, TaskChangeField>): FieldValues {
  return {
    title: task.title,
    description: task.description,
    dueDate: task.dueDate,
    dueTime: task.dueTime,
    subjectId: task.subjectId,
  }
}

export interface ChangeRow {
  field: TaskChangeField
  moodleValue: string | null
  myValue: string | null
}

// Campos cuyo valor es distinto entre dos fotos de la tarea.
export function changedFields(before: FieldValues, after: FieldValues): TaskChangeField[] {
  return TASK_CHANGE_FIELDS.filter((field) => before[field] !== after[field])
}

// Edición del estudiante: por cada campo cambiado, lo último de Moodle (o, si no hay copia, lo que había)
// y lo que escribió el estudiante.
export function buildMineRows(before: FieldValues, after: FieldValues, moodle: FieldValues | null): ChangeRow[] {
  return changedFields(before, after).map((field) => ({
    field,
    moodleValue: moodle ? moodle[field] : before[field],
    myValue: after[field],
  }))
}

// Moodle pisa la versión del estudiante: se guarda la del estudiante (`mine`) junto a la de Moodle.
export function buildOverrideRows(mine: FieldValues, moodle: FieldValues): ChangeRow[] {
  return changedFields(mine, moodle).map((field) => ({ field, moodleValue: moodle[field], myValue: mine[field] }))
}

// «Volver a mi versión»: para cada campo, el valor MÁS RECIENTE del estudiante (`changes` viene con
// lo más nuevo primero); solo cuenta si hoy el campo vale otra cosa. Sin cambios que restaurar → {}.
export function planRevert(changes: TaskChange[], current: FieldValues): Partial<FieldValues> {
  const plan: Partial<FieldValues> = {}
  const seen = new Set<TaskChangeField>()
  for (const change of changes) {
    if (seen.has(change.field)) continue
    seen.add(change.field)
    if (change.myValue !== current[change.field]) plan[change.field] = change.myValue
  }
  return plan
}

// De las versiones existentes (más nueva primero), cuáles sobran para quedarse con `max`.
export function versionsToDrop(versionIdsNewestFirst: string[], max: number = MAX_VERSIONS_PER_TASK): string[] {
  return versionIdsNewestFirst.slice(max)
}
