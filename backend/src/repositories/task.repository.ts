// =============================================================================
// repositories/task.repository.ts — Capa de Acceso a Datos (Tareas)
// =============================================================================
// Aquí se gestionan las operaciones CRUD (Create, Read, Update, Delete) sobre
// la colección de tareas en memoria.
// -----------------------------------------------------------------------------

import type { Task, TaskFilters } from '../types/index.js'

export interface ITaskRepository {
  findAll(filters?: TaskFilters): Promise<Task[]>
  findById(id: string): Promise<Task | null>
  create(task: Task): Promise<Task>
  update(id: string, updates: Partial<Task>): Promise<Task | null>
  delete(id: string): Promise<boolean>
  // Cambia la materia de todas las tareas de `fromSubjectId` a `toSubjectId`
  // y devuelve cuántas cambió. En PostgreSQL será UNA sola sentencia:
  //   UPDATE tasks SET subject_id = $2 WHERE subject_id = $1
  reassignSubject(fromSubjectId: string, toSubjectId: string): Promise<number>
  // Deja «Sin materia» (subjectId null) todas las tareas de una materia y
  // devuelve cuántas cambió. En PostgreSQL:
  //   UPDATE tasks SET subject_id = NULL WHERE subject_id = $1
  unassignSubject(subjectId: string): Promise<number>
  // UIDs externos (eventos de Moodle) ya registrados. Sirve para que la
  // sincronización salte lo que ya existe y no cree duplicados.
  findExternalUids(): Promise<Set<string>>
  // "Lápidas": UIDs de tareas importadas que el usuario borró a mano. La
  // sincronización no vuelve a crear esos eventos.
  dismissExternalUid(uid: string): Promise<void>
  findDismissedUids(): Promise<Set<string>>
}

export class InMemoryTaskRepository implements ITaskRepository {
  // Lista en memoria. Incluimos un par de tareas de ejemplo para que puedas
  // probar la API en cuanto enciendas el servidor.
  private tasks: Task[] = [
    {
      id: 'task-1',
      title: 'Repasar conceptos de arquitectura en capas',
      description: 'Entender la diferencia entre controlador, servicio y repositorio.',
      subjectId: 'ing',
      priority: 'high',
      dueDate: '2026-10-30',
      dueTime: '23:59',
      completed: false,
      source: 'manual',
      externalUid: null,
      archivedAt: null,
      confirmedAt: null,
      createdAt: '2026-10-20T10:00:00.000Z',
      updatedAt: '2026-10-20T10:00:00.000Z',
    },
    {
      id: 'task-2',
      title: 'Configurar conexión PostgreSQL',
      description: 'Hito siguiente del roadmap de StudyFlow.',
      subjectId: 'bd',
      priority: 'medium',
      dueDate: null,
      dueTime: null,
      completed: false,
      source: 'manual',
      externalUid: null,
      archivedAt: null,
      confirmedAt: null,
      createdAt: '2026-10-21T12:00:00.000Z',
      updatedAt: '2026-10-21T12:00:00.000Z',
    },
  ]

  async findAll(filters?: TaskFilters): Promise<Task[]> {
    let result = [...this.tasks]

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
      if (filters.archived !== undefined) {
        result = result.filter((task) => (task.archivedAt !== null) === filters.archived)
      }
      if (filters.source) {
        result = result.filter((task) => task.source === filters.source)
      }
    }

    // Ordenamos por fecha de creación descendente (las más recientes primero)
    return result.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
  }

  async findById(id: string): Promise<Task | null> {
    const task = this.tasks.find((t) => t.id === id)
    return task ? { ...task } : null
  }

  async create(task: Task): Promise<Task> {
    this.tasks.push(task)
    return { ...task }
  }

  async update(id: string, updates: Partial<Task>): Promise<Task | null> {
    const index = this.tasks.findIndex((t) => t.id === id)
    if (index === -1) {
      return null
    }

    // Fusionamos los datos existentes con las modificaciones
    const updatedTask: Task = {
      ...this.tasks[index],
      ...updates,
      updatedAt: new Date().toISOString(),
    }

    this.tasks[index] = updatedTask
    return { ...updatedTask }
  }

  async delete(id: string): Promise<boolean> {
    const initialLength = this.tasks.length
    this.tasks = this.tasks.filter((t) => t.id !== id)
    // Si la longitud disminuyó, significa que se eliminó con éxito
    return this.tasks.length < initialLength
  }

  async reassignSubject(fromSubjectId: string, toSubjectId: string): Promise<number> {
    const now = new Date().toISOString()
    let moved = 0
    // Creamos objetos NUEVOS para las tareas que cambian (no mutamos los
    // existentes), igual que hace `update`.
    this.tasks = this.tasks.map((task) => {
      if (task.subjectId !== fromSubjectId) return task
      moved++
      return { ...task, subjectId: toSubjectId, updatedAt: now }
    })
    return moved
  }

  async unassignSubject(subjectId: string): Promise<number> {
    const now = new Date().toISOString()
    let changed = 0
    this.tasks = this.tasks.map((task) => {
      if (task.subjectId !== subjectId) return task
      changed++
      return { ...task, subjectId: null, updatedAt: now }
    })
    return changed
  }

  async findExternalUids(): Promise<Set<string>> {
    const uids = this.tasks.map((t) => t.externalUid).filter((uid): uid is string => uid !== null)
    return new Set(uids)
  }

  // Un Set ya ignora los repetidos, igual que ON CONFLICT DO NOTHING en PostgreSQL.
  private dismissedUids = new Set<string>()

  async dismissExternalUid(uid: string): Promise<void> {
    this.dismissedUids.add(uid)
  }

  async findDismissedUids(): Promise<Set<string>> {
    return new Set(this.dismissedUids)
  }
}
