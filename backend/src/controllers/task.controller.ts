// =============================================================================
// controllers/task.controller.ts — Controlador HTTP (Tareas)
// =============================================================================
// Maneja todas las peticiones relacionadas con /api/tasks.
// Fíjate en los códigos de estado HTTP usados (estándar REST):
// - 200 OK: Solicitud exitosa (lectura o actualización).
// - 201 Created: Un nuevo recurso fue creado exitosamente.
// - 204 No Content: Solicitud exitosa, sin cuerpo que devolver (común al borrar).
// -----------------------------------------------------------------------------

import type { Request, Response, NextFunction } from 'express'
import type { TaskService } from '../services/task.service.js'
import { VALID_PRIORITIES, type Priority, type TaskFilters } from '../types/index.js'
import { ValidationError } from '../errors/AppError.js'

export class TaskController {
  constructor(private taskService: TaskService) {}

  // GET /api/tasks
  // Soporta filtros opcionales en query params: ?subjectId=web&completed=true&priority=high
  getAll = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const filters: TaskFilters = {}

      if (typeof req.query.subjectId === 'string') {
        filters.subjectId = req.query.subjectId
      }

      if (req.query.completed !== undefined) {
        // En HTTP, los query params siempre llegan como string: "true" o "false"
        filters.completed = req.query.completed === 'true'
      }

      if (req.query.priority !== undefined) {
        // `as Priority` no comprueba nada en tiempo de ejecución: primero
        // verificamos que el texto sea uno de los valores permitidos.
        if (!VALID_PRIORITIES.includes(req.query.priority as Priority)) {
          throw new ValidationError(`Prioridad inválida. Debe ser una de: ${VALID_PRIORITIES.join(', ')}`)
        }
        filters.priority = req.query.priority as Priority
      }

      const tasks = await this.taskService.getAllTasks(filters)
      res.status(200).json(tasks)
    } catch (error) {
      next(error)
    }
  }

  // GET /api/tasks/:id
  getById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { id } = req.params
      const task = await this.taskService.getTaskById(id)
      res.status(200).json(task)
    } catch (error) {
      next(error)
    }
  }

  // POST /api/tasks
  create = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const createdTask = await this.taskService.createTask(req.body)
      res.status(201).json(createdTask)
    } catch (error) {
      next(error)
    }
  }

  // PUT /api/tasks/:id
  update = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { id } = req.params
      const updatedTask = await this.taskService.updateTask(id, req.body)
      res.status(200).json(updatedTask)
    } catch (error) {
      next(error)
    }
  }

  // PATCH /api/tasks/:id/toggle
  // PATCH se usa para modificaciones parciales o acciones específicas sobre el recurso
  toggle = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { id } = req.params
      const toggledTask = await this.taskService.toggleTaskCompleted(id)
      res.status(200).json(toggledTask)
    } catch (error) {
      next(error)
    }
  }

  // DELETE /api/tasks/:id
  delete = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { id } = req.params
      await this.taskService.deleteTask(id)
      // 204 No Content indica que la acción se completó y no hay cuerpo de respuesta
      res.status(204).send()
    } catch (error) {
      next(error)
    }
  }
}
