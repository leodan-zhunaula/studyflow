// =============================================================================
// services/task.service.ts — Lógica de Negocio (Tareas)
// =============================================================================
// ¿QUÉ HACE ESTE SERVICIO?
// 1. Aplica validaciones de reglas de negocio (ej. título obligatorio, materia válida).
// 2. Protege la integridad referencial: una tarea NO se puede crear con una materia inexistente.
// 3. Genera identificadores (UUID) y marcas de tiempo (`createdAt`, `updatedAt`).
// 4. Lanza errores semánticos (`ValidationError`, `NotFoundError`) que el middleware capturará.
// -----------------------------------------------------------------------------

import { randomUUID } from 'node:crypto'
import type { ITaskRepository } from '../repositories/task.repository.js'
import type { ISubjectRepository } from '../repositories/subject.repository.js'
import type { CreateTaskDTO, Priority, Task, TaskFilters, UpdateTaskDTO } from '../types/index.js'
import { NotFoundError, ValidationError } from '../errors/AppError.js'

const VALID_PRIORITIES: Priority[] = ['low', 'medium', 'high']

export class TaskService {
  // Inyectamos ambos repositorios:
  // Necesitamos `subjectRepository` para verificar que la materia asignada exista.
  constructor(
    private taskRepository: ITaskRepository,
    private subjectRepository: ISubjectRepository,
  ) {}

  async getAllTasks(filters?: TaskFilters): Promise<Task[]> {
    return this.taskRepository.findAll(filters)
  }

  async getTaskById(id: string): Promise<Task> {
    const task = await this.taskRepository.findById(id)
    if (!task) {
      throw new NotFoundError(`No se encontró la tarea con id: '${id}'`)
    }
    return task
  }

  async createTask(dto: CreateTaskDTO): Promise<Task> {
    // 1. Regla de negocio: El título es obligatorio y no puede ser solo espacios
    const trimmedTitle = dto.title?.trim()
    if (!trimmedTitle) {
      throw new ValidationError('El título de la tarea es obligatorio y no puede estar vacío.')
    }

    // 2. Regla de negocio: La materia asignada debe existir
    if (!dto.subjectId) {
      throw new ValidationError('Debes especificar un subjectId para la tarea.')
    }
    const subject = await this.subjectRepository.findById(dto.subjectId)
    if (!subject) {
      throw new ValidationError(`La materia con id '${dto.subjectId}' no existe.`)
    }

    // 3. Regla de negocio: Prioridad válida
    const priority = dto.priority ?? 'medium'
    if (!VALID_PRIORITIES.includes(priority)) {
      throw new ValidationError(`Prioridad inválida. Debe ser una de: ${VALID_PRIORITIES.join(', ')}`)
    }

    // 4. Construimos la entidad completa
    const now = new Date().toISOString()
    const newTask: Task = {
      id: randomUUID(),
      title: trimmedTitle,
      description: dto.description?.trim() ?? '',
      subjectId: dto.subjectId,
      priority,
      dueDate: dto.dueDate || null,
      completed: false,
      createdAt: now,
      updatedAt: now,
    }

    return this.taskRepository.create(newTask)
  }

  async updateTask(id: string, dto: UpdateTaskDTO): Promise<Task> {
    // Verificamos que la tarea exista antes de intentar modificarla
    const existingTask = await this.taskRepository.findById(id)
    if (!existingTask) {
      throw new NotFoundError(`No se encontró la tarea con id: '${id}'`)
    }

    const updates: Partial<Task> = {}

    // Validar título si viene en la solicitud
    if (dto.title !== undefined) {
      const trimmed = dto.title.trim()
      if (!trimmed) {
        throw new ValidationError('El título no puede quedar vacío.')
      }
      updates.title = trimmed
    }

    if (dto.description !== undefined) {
      updates.description = dto.description.trim()
    }

    // Validar materia si viene en la solicitud
    if (dto.subjectId !== undefined) {
      const subject = await this.subjectRepository.findById(dto.subjectId)
      if (!subject) {
        throw new ValidationError(`La materia con id '${dto.subjectId}' no existe.`)
      }
      updates.subjectId = dto.subjectId
    }

    // Validar prioridad si viene en la solicitud
    if (dto.priority !== undefined) {
      if (!VALID_PRIORITIES.includes(dto.priority)) {
        throw new ValidationError(`Prioridad inválida. Debe ser una de: ${VALID_PRIORITIES.join(', ')}`)
      }
      updates.priority = dto.priority
    }

    if (dto.dueDate !== undefined) {
      updates.dueDate = dto.dueDate || null
    }

    if (dto.completed !== undefined) {
      updates.completed = Boolean(dto.completed)
    }

    const updated = await this.taskRepository.update(id, updates)
    if (!updated) {
      throw new NotFoundError(`Error al actualizar la tarea con id: '${id}'`)
    }

    return updated
  }

  async toggleTaskCompleted(id: string): Promise<Task> {
    const existingTask = await this.getTaskById(id)
    const updated = await this.taskRepository.update(id, {
      completed: !existingTask.completed,
    })
    return updated!
  }

  async deleteTask(id: string): Promise<void> {
    const deleted = await this.taskRepository.delete(id)
    if (!deleted) {
      throw new NotFoundError(`No se encontró la tarea con id: '${id}' para eliminar`)
    }
  }
}
