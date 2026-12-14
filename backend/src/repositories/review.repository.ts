// =============================================================================
// repositories/review.repository.ts — Elementos de Revisión (en memoria)
// =============================================================================
// Guarda lo que una sincronización dejó pendiente de decidir (ya no está en
// Moodle, posible duplicado, cambió, materia nueva, volvió). Un elemento
// «abierto» no tiene `resolvedAt`; al resolverlo se CONSERVA con su
// `resolution`, para no volver a avisar de lo mismo (p. ej. «Mantener separada»).
// -----------------------------------------------------------------------------

import { randomUUID } from 'node:crypto'
import type {
  ReviewChange,
  ReviewMoodleFields,
  ReviewResolution,
  ReviewType,
} from '../types/index.js'

// Un elemento tal como se guarda (la API solo expone una parte: ver ReviewItem).
export interface StoredReviewItem {
  id: string
  type: ReviewType
  taskId: string | null
  otherTaskId: string | null
  subjectId: string | null
  similarSubjectId: string | null
  courseCode: string | null
  similarity: number | null
  changes: ReviewChange[] | null
  // Lo que Moodle mandó, para aplicarlo al resolver. No sale por la API.
  moodleFields: ReviewMoodleFields | null
  keptAt: string | null
  createdAt: string
  resolvedAt: string | null
  resolution: ReviewResolution | null
}

export type NewReviewItem = Partial<Omit<StoredReviewItem, 'id' | 'type' | 'resolvedAt' | 'resolution'>> & {
  type: ReviewType
}

// Lo que se puede cambiar de un elemento abierto (p. ej. Moodle volvió a
// cambiar la misma tarea: se actualiza el «después» en vez de crear otro).
export interface ReviewItemPatch {
  changes?: ReviewChange[] | null
  moodleFields?: ReviewMoodleFields | null
  similarity?: number | null
  similarSubjectId?: string | null
}

export interface IReviewRepository {
  create(userId: string, item: NewReviewItem): Promise<StoredReviewItem>
  // Abiertos, los más antiguos primero.
  findOpen(userId: string, type?: ReviewType): Promise<StoredReviewItem[]>
  findById(userId: string, id: string): Promise<StoredReviewItem | null>
  // El elemento ABIERTO de ese tipo para esa tarea (o materia), si existe.
  findOpenFor(
    userId: string,
    type: ReviewType,
    target: { taskId?: string; subjectId?: string },
  ): Promise<StoredReviewItem | null>
  patch(userId: string, id: string, patch: ReviewItemPatch): Promise<StoredReviewItem | null>
  // Marca como resuelto. Devuelve null si no existe o ya estaba resuelto.
  resolve(userId: string, id: string, resolution: ReviewResolution, at: string): Promise<StoredReviewItem | null>
  // ¿Se resolvió alguna vez un elemento así para esa tarea con esa resolución?
  hasResolved(userId: string, type: ReviewType, taskId: string, resolution: ReviewResolution): Promise<boolean>
  // Ids de tarea con un elemento abierto de ese tipo (p. ej. las «ya no está»,
  // que no deben salir en la lista de tareas).
  findOpenTaskIds(userId: string, type: ReviewType): Promise<Set<string>>
  // Quita los elementos (abiertos o no) de una tarea que se borró.
  removeForTask(userId: string, taskId: string): Promise<void>
  removeForSubject(userId: string, subjectId: string): Promise<void>
}

export class InMemoryReviewRepository implements IReviewRepository {
  private items: Array<StoredReviewItem & { userId: string }> = []

  private strip({ userId: _userId, ...item }: StoredReviewItem & { userId: string }): StoredReviewItem {
    return {
      ...item,
      changes: item.changes ? item.changes.map((c) => ({ ...c })) : null,
      moodleFields: item.moodleFields ? { ...item.moodleFields } : null,
    }
  }

  async create(userId: string, item: NewReviewItem): Promise<StoredReviewItem> {
    const stored = {
      id: randomUUID(),
      userId,
      type: item.type,
      taskId: item.taskId ?? null,
      otherTaskId: item.otherTaskId ?? null,
      subjectId: item.subjectId ?? null,
      similarSubjectId: item.similarSubjectId ?? null,
      courseCode: item.courseCode ?? null,
      similarity: item.similarity ?? null,
      changes: item.changes ?? null,
      moodleFields: item.moodleFields ?? null,
      keptAt: item.keptAt ?? null,
      createdAt: item.createdAt ?? new Date().toISOString(),
      resolvedAt: null,
      resolution: null,
    }
    this.items.push(stored)
    return this.strip(stored)
  }

  async findOpen(userId: string, type?: ReviewType): Promise<StoredReviewItem[]> {
    return this.items
      .filter((i) => i.userId === userId && i.resolvedAt === null && (type === undefined || i.type === type))
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .map((i) => this.strip(i))
  }

  async findById(userId: string, id: string): Promise<StoredReviewItem | null> {
    const found = this.items.find((i) => i.userId === userId && i.id === id)
    return found ? this.strip(found) : null
  }

  async findOpenFor(
    userId: string,
    type: ReviewType,
    target: { taskId?: string; subjectId?: string },
  ): Promise<StoredReviewItem | null> {
    const found = this.items.find(
      (i) =>
        i.userId === userId &&
        i.resolvedAt === null &&
        i.type === type &&
        (target.taskId === undefined || i.taskId === target.taskId) &&
        (target.subjectId === undefined || i.subjectId === target.subjectId),
    )
    return found ? this.strip(found) : null
  }

  async patch(userId: string, id: string, patch: ReviewItemPatch): Promise<StoredReviewItem | null> {
    const found = this.items.find((i) => i.userId === userId && i.id === id)
    if (!found) return null
    if (patch.changes !== undefined) found.changes = patch.changes
    if (patch.moodleFields !== undefined) found.moodleFields = patch.moodleFields
    if (patch.similarity !== undefined) found.similarity = patch.similarity
    if (patch.similarSubjectId !== undefined) found.similarSubjectId = patch.similarSubjectId
    return this.strip(found)
  }

  async resolve(
    userId: string,
    id: string,
    resolution: ReviewResolution,
    at: string,
  ): Promise<StoredReviewItem | null> {
    const found = this.items.find((i) => i.userId === userId && i.id === id && i.resolvedAt === null)
    if (!found) return null
    found.resolvedAt = at
    found.resolution = resolution
    return this.strip(found)
  }

  async hasResolved(userId: string, type: ReviewType, taskId: string, resolution: ReviewResolution): Promise<boolean> {
    return this.items.some(
      (i) => i.userId === userId && i.type === type && i.taskId === taskId && i.resolution === resolution,
    )
  }

  async findOpenTaskIds(userId: string, type: ReviewType): Promise<Set<string>> {
    const ids = this.items
      .filter((i) => i.userId === userId && i.resolvedAt === null && i.type === type)
      .map((i) => i.taskId)
      .filter((id): id is string => id !== null)
    return new Set(ids)
  }

  async removeForTask(userId: string, taskId: string): Promise<void> {
    this.items = this.items.filter((i) => !(i.userId === userId && (i.taskId === taskId || i.otherTaskId === taskId)))
  }

  async removeForSubject(userId: string, subjectId: string): Promise<void> {
    this.items = this.items.filter((i) => !(i.userId === userId && i.subjectId === subjectId))
  }
}
