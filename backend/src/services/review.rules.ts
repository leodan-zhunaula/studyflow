// =============================================================================
// services/review.rules.ts — Reglas PURAS de la Revisión v0.4
// =============================================================================
// Funciones sin base de datos ni reloj: reciben datos y devuelven datos, así se
// prueban caso por caso (review.rules.test.ts). Aquí viven:
//   - normalizeTitle / fingerprint: la «huella exacta» (REQUISITOS v0.4 · 5).
//   - similarity: «¿se parecen ≥ 80 %?» entre dos tareas.
//   - diffMoodleFields: qué campos de Moodle cambiaron entre dos copias.
//
// ¿POR QUÉ NO pg_trgm? PostgreSQL tiene una extensión (pg_trgm) que mide
// similitud con trigramas. Aquí se usa la MISMA idea (trigramas) pero en
// TypeScript, para que el repositorio en memoria (pruebas) y el de PostgreSQL
// den exactamente el mismo resultado y no haga falta instalar una extensión.
// -----------------------------------------------------------------------------

import type { ReviewChange, ReviewChangeField } from '../types/index.js'

// Porcentaje mínimo para considerar «Posible duplicado» (REQUISITOS v0.4 · 5).
export const DUPLICATE_THRESHOLD = 80

// Minúsculas, sin tildes, sin signos y con un solo espacio entre palabras.
// «  Entrega   Práctica #1!! » → «entrega practica 1».
export function normalizeTitle(title: string): string {
  return title
    .normalize('NFD')
    .replace(/\p{M}/gu, '') // quita las marcas de tilde que separó NFD
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ') // todo lo que no sea letra o número → espacio
    .trim()
}

// Huella exacta = título normalizado + materia + fecha. Dos tareas con la misma
// huella son la misma entrega: la de Moodle se descarta sola.
export function fingerprint(task: { title: string; subjectId: string | null; dueDate: string | null }): string {
  return [normalizeTitle(task.title), task.subjectId ?? '', task.dueDate ?? ''].join('|')
}

// Trigramas de un texto: todas las ventanas de 3 letras del texto normalizado,
// rellenado con espacios. «gato» → «  g», « ga», «gat», «ato», «to ».
function trigrams(text: string): Set<string> {
  const normalized = normalizeTitle(text)
  const result = new Set<string>()
  if (normalized === '') return result
  const padded = `  ${normalized} `
  for (let i = 0; i <= padded.length - 3; i++) result.add(padded.slice(i, i + 3))
  return result
}

// Similitud de Jaccard entre dos conjuntos: |A ∩ B| / |A ∪ B|, de 0 a 1.
function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 && b.size === 0) return 1
  if (a.size === 0 || b.size === 0) return 0
  let shared = 0
  for (const gram of a) if (b.has(gram)) shared++
  return shared / (a.size + b.size - shared)
}

// Los números que aparecen en el texto, en orden: «Tarea 2 de 10» → «2,10».
function numbersIn(text: string): string {
  return (normalizeTitle(text).match(/\d+/g) ?? []).join(',')
}

export interface Comparable {
  title: string
  description: string
}

// Parecido (0–100) entre dos tareas.
//   - Título: siempre se compara.
//   - Descripción: solo si LAS DOS tienen; si una está vacía no cuenta (una
//     tarea manual casi nunca la lleva y no debe bajar la nota de una de Moodle).
//   - Guarda de números: «Tarea 1» y «Tarea 2» comparten casi todos sus
//     trigramas pero son entregas distintas, así que si los números del título
//     no coinciden el resultado es 0.
export function similarity(a: Comparable, b: Comparable): number {
  if (numbersIn(a.title) !== numbersIn(b.title)) return 0
  const titleScore = jaccard(trigrams(a.title), trigrams(b.title))
  const hasBothDescriptions = a.description.trim() !== '' && b.description.trim() !== ''
  const score = hasBothDescriptions
    ? (titleScore + jaccard(trigrams(a.description), trigrams(b.description))) / 2
    : titleScore
  return Math.round(score * 100)
}

// Los campos que manda Moodle (y que el estudiante también puede editar).
export interface MoodleFields {
  title: string
  description: string
  dueDate: string | null
  dueTime: string | null
  subjectId: string | null
}

export const MOODLE_FIELD_NAMES: ReviewChangeField[] = ['title', 'description', 'dueDate', 'dueTime', 'subjectId']

// Campos distintos entre `before` y `after`, con la forma de ReviewItem.changes.
export function diffMoodleFields(before: MoodleFields, after: MoodleFields): ReviewChange[] {
  return MOODLE_FIELD_NAMES.filter((field) => before[field] !== after[field]).map((field) => ({
    field,
    before: before[field],
    after: after[field],
  }))
}

export function sameMoodleFields(a: MoodleFields, b: MoodleFields): boolean {
  return diffMoodleFields(a, b).length === 0
}
