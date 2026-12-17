// =============================================================================
// repositories/task.repository.ts — Capa de Acceso a Datos (Tareas)
// =============================================================================
// Aquí se gestionan las operaciones CRUD (Create, Read, Update, Delete) sobre
// la colección de tareas en memoria.
// -----------------------------------------------------------------------------

import { DEFAULT_ACCOUNT_ID } from '../config/env.js'
import type { Task, TaskFilters } from '../types/index.js'
import type { MoodleFields } from '../services/review.rules.js'

interface StoredTask extends Task {
  userId: string
  // Copia de lo último que envió Moodle (no sale por la API).
  moodleSnapshot?: MoodleFields | null
}

function toTask({ userId: _userId, moodleSnapshot: _snapshot, ...task }: StoredTask): Task {
  return { ...task }
}

// Una tarea borrada por el trabajo de las 24 h (CP-011): de quién era y su UID de Moodle (lápida).
export interface PurgedTask {
  userId: string
  id: string
  externalUid: string | null
}

export interface ITaskRepository {
  findAll(userId: string, filters?: TaskFilters): Promise<Task[]>
  findById(userId: string, id: string): Promise<Task | null>
  // `snapshot`: lo que Moodle mandó al crearla (solo tareas importadas).
  create(userId: string, task: Task, snapshot?: MoodleFields | null): Promise<Task>
  update(userId: string, id: string, updates: Partial<Task>): Promise<Task | null>
  delete(userId: string, id: string): Promise<boolean>
  // Cambia la materia de todas las tareas de `fromSubjectId` a `toSubjectId`
  // dentro de la cuenta `userId` y devuelve cuántas cambió.
  reassignSubject(userId: string, fromSubjectId: string, toSubjectId: string): Promise<number>
  // Deja «Sin materia» (subjectId null) todas las tareas de una materia dentro
  // de la cuenta `userId` y devuelve cuántas cambió.
  unassignSubject(userId: string, subjectId: string): Promise<number>
  // UIDs externos (eventos de Moodle) ya registrados para la cuenta.
  findExternalUids(userId: string): Promise<Set<string>>
  // "Lápidas": UIDs de tareas importadas que el usuario borró a mano.
  dismissExternalUid(userId: string, uid: string): Promise<void>
  findDismissedUids(userId: string): Promise<Set<string>>
  // Copia de lo último que envió Moodle, por id de tarea. Las tareas sin copia
  // (importadas antes de la v0.4) no aparecen en el mapa.
  findMoodleSnapshots(userId: string): Promise<Map<string, MoodleFields>>
  setMoodleSnapshot(userId: string, id: string, snapshot: MoodleFields): Promise<void>
  // CP-011: borra, de TODAS las cuentas, las completadas con `completedAt` estrictamente anterior a
  // `cutoff`, y apunta la lápida de las de Moodle. NO toca el contador `completedTotal`. Atómico.
  purgeCompletedBefore(cutoff: Date): Promise<PurgedTask[]>
}

export class InMemoryTaskRepository implements ITaskRepository {
  // Lista en memoria. Incluimos un par de tareas de ejemplo asignadas a la
  // cuenta por defecto para poder probar la API en cuanto enciendas el servidor.
  private tasks: StoredTask[]
  // Contador histórico de completadas por cuenta (en PostgreSQL lo mantiene un trigger).
  private completedTotals = new Map<string, number>()

  constructor(defaultUserId: string = DEFAULT_ACCOUNT_ID) {
    this.tasks = [
      {
        id: 'task-1',
        userId: defaultUserId,
        title: 'Repasar conceptos de arquitectura en capas',
        description: 'Entender la diferencia entre controlador, servicio y repositorio.',
        subjectId: 'ing',
        priority: 'high',
        dueDate: '2026-10-30',
        dueTime: '23:59',
        completed: false,
        source: 'manual',
        externalUid: null,
        confirmedAt: null,
        linkedToMoodle: false,
        moodleUpdatedAt: null,
        externalUrl: null,
        reminders: null,
        reminderAt: null,
        completedAt: null,
        createdAt: '2026-10-20T10:00:00.000Z',
        updatedAt: '2026-10-20T10:00:00.000Z',
      },
      {
        id: 'task-2',
        userId: defaultUserId,
        title: 'Configurar conexión PostgreSQL',
        description: 'Hito siguiente del roadmap de StudyFlow.',
        subjectId: 'bd',
        priority: 'medium',
        dueDate: null,
        dueTime: null,
        completed: false,
        source: 'manual',
        externalUid: null,
        confirmedAt: null,
        linkedToMoodle: false,
        moodleUpdatedAt: null,
        externalUrl: null,
        reminders: null,
        reminderAt: null,
        completedAt: null,
        createdAt: '2026-10-21T12:00:00.000Z',
        updatedAt: '2026-10-21T12:00:00.000Z',
      },
    ]
  }

  async findAll(userId: string, filters?: TaskFilters): Promise<Task[]> {
    let result = this.tasks.filter((task) => task.userId === userId)

    // Si el cliente envió filtros, los aplicamos:
    if (filters) {
      // `!== undefined` (y no un simple `if`): null es un filtro válido,
      // significa «solo las tareas Sin materia».
      if (filters.subjectId !== undefined) {
        result = result.filter((task) => task.subjectId === filters.subjectId)
      }
      if (filters.completed !== undefined) {
        result = result.filter((task) => task.completed === filters.completed)
      }
      if (filters.priority) {
        result = result.filter((task) => task.priority === filters.priority)
      }
      if (filters.source) {
        result = result.filter((task) => task.source === filters.source)
      }
    }

    // Ordenamos por fecha de creación descendente (las más recientes primero)
    return result
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .map(toTask)
  }

  async findById(userId: string, id: string): Promise<Task | null> {
    const task = this.tasks.find((t) => t.userId === userId && t.id === id)
    return task ? toTask(task) : null
  }

  // Lo lee InMemoryStatsRepository.
  getCompletedTotal(userId: string): number {
    return this.completedTotals.get(userId) ?? 0
  }

  private bumpCompleted(userId: string, delta: number): void {
    this.completedTotals.set(userId, Math.max(0, (this.completedTotals.get(userId) ?? 0) + delta))
  }

  async create(userId: string, task: Task, snapshot: MoodleFields | null = null): Promise<Task> {
    const stored: StoredTask = { ...task, userId, moodleSnapshot: snapshot ? { ...snapshot } : null }
    this.tasks.push(stored)
    if (stored.completed) this.bumpCompleted(userId, 1)
    return toTask(stored)
  }

  async update(userId: string, id: string, updates: Partial<Task>): Promise<Task | null> {
    const index = this.tasks.findIndex((t) => t.userId === userId && t.id === id)
    if (index === -1) {
      return null
    }

    // Fusionamos los datos existentes con las modificaciones
    const updatedTask: StoredTask = {
      ...this.tasks[index],
      ...updates,
      userId: this.tasks[index].userId,
      updatedAt: new Date().toISOString(),
    }

    const wasCompleted = this.tasks[index].completed
    this.tasks[index] = updatedTask
    if (updatedTask.completed && !wasCompleted) this.bumpCompleted(userId, 1)
    else if (!updatedTask.completed && wasCompleted) this.bumpCompleted(userId, -1)
    return toTask(updatedTask)
  }

  async purgeCompletedBefore(cutoff: Date): Promise<PurgedTask[]> {
    const purged: PurgedTask[] = []
    this.tasks = this.tasks.filter((task) => {
      const expired = task.completed && task.completedAt !== null && new Date(task.completedAt).getTime() < cutoff.getTime()
      if (expired) purged.push({ userId: task.userId, id: task.id, externalUid: task.externalUid })
      return !expired
    })
    for (const { userId, externalUid } of purged) if (externalUid !== null) await this.dismissExternalUid(userId, externalUid)
    return purged
  }

  async delete(userId: string, id: string): Promise<boolean> {
    const initialLength = this.tasks.length
    this.tasks = this.tasks.filter((t) => !(t.userId === userId && t.id === id))
    // Si la longitud disminuyó, significa que se eliminó con éxito
    return this.tasks.length < initialLength
  }

  async reassignSubject(userId: string, fromSubjectId: string, toSubjectId: string): Promise<number> {
    const now = new Date().toISOString()
    let moved = 0
    // Creamos objetos NUEVOS para las tareas que cambian (no mutamos los
    // existentes), igual que hace `update`.
    this.tasks = this.tasks.map((task) => {
      if (task.userId !== userId || task.subjectId !== fromSubjectId) return task
      moved++
      // La copia de Moodle también cambia de materia: mover tareas entre materias
      // no es «editar» y no debe provocar un aviso falso en la siguiente sincronización.
      const snapshot = task.moodleSnapshot?.subjectId === fromSubjectId ? { ...task.moodleSnapshot, subjectId: toSubjectId } : task.moodleSnapshot
      return { ...task, subjectId: toSubjectId, moodleSnapshot: snapshot, updatedAt: now }
    })
    return moved
  }

  async unassignSubject(userId: string, subjectId: string): Promise<number> {
    const now = new Date().toISOString()
    let changed = 0
    this.tasks = this.tasks.map((task) => {
      if (task.userId !== userId || task.subjectId !== subjectId) return task
      changed++
      const snapshot = task.moodleSnapshot?.subjectId === subjectId ? { ...task.moodleSnapshot, subjectId: null } : task.moodleSnapshot
      return { ...task, subjectId: null, moodleSnapshot: snapshot, updatedAt: now }
    })
    return changed
  }

  async findExternalUids(userId: string): Promise<Set<string>> {
    const uids = this.tasks
      .filter((t) => t.userId === userId)
      .map((t) => t.externalUid)
      .filter((uid): uid is string => uid !== null)
    return new Set(uids)
  }

  // Lápidas por cuenta: un Set por userId.
  private dismissedUids = new Map<string, Set<string>>()

  async dismissExternalUid(userId: string, uid: string): Promise<void> {
    let set = this.dismissedUids.get(userId)
    if (!set) {
      set = new Set<string>()
      this.dismissedUids.set(userId, set)
    }
    set.add(uid)
  }

  async findDismissedUids(userId: string): Promise<Set<string>> {
    return new Set(this.dismissedUids.get(userId))
  }

  async findMoodleSnapshots(userId: string): Promise<Map<string, MoodleFields>> {
    const result = new Map<string, MoodleFields>()
    for (const task of this.tasks) {
      if (task.userId === userId && task.moodleSnapshot) result.set(task.id, { ...task.moodleSnapshot })
    }
    return result
  }

  async setMoodleSnapshot(userId: string, id: string, snapshot: MoodleFields): Promise<void> {
    const task = this.tasks.find((t) => t.userId === userId && t.id === id)
    if (task) task.moodleSnapshot = { ...snapshot }
  }
}
