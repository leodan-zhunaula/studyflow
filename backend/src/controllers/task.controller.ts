// =============================================================================
// controllers/task.controller.ts — Controlador HTTP (Tareas)
// =============================================================================
// Maneja todas las peticiones relacionadas con /api/tasks.
// Fíjate en los códigos de estado HTTP usados (estándar REST):
// - 200 OK: Solicitud exitosa (lectura o actualización).
// - 201 Created: Un nuevo recurso fue creado exitosamente.
// - 204 No Content: Solicitud exitosa, sin cuerpo que devolver (común al borrar).
//
// Cada método pide un Result al servicio y lo entrega a `sendResult`.
// El try/catch SIGUE existiendo, pero solo para errores INESPERADOS (bugs):
// esos van con `next(error)` al errorHandler, que responde 500.
// -----------------------------------------------------------------------------

import type { Request, Response, NextFunction } from 'express'
import type { TaskService } from '../services/task.service.js'
import { VALID_PRIORITIES, type Priority, type TaskFilters } from '../types/index.js'
import { ValidationError } from '../errors/AppError.js'
import { err } from '../shared/result.js'
import { sendResult } from './sendResult.js'

export class TaskController {
  constructor(private taskService: TaskService) {}

  // GET /api/tasks
  // Soporta filtros opcionales en query params: ?subjectId=web&completed=true&priority=high
  getAll = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const filters: TaskFilters = {}

      // ?subjectId=none -> solo las tareas «Sin materia». En una URL no se
      // puede mandar null, así que usamos una palabra reservada (ningún id de
      // materia es 'none': los ids son UUID).
      if (typeof req.query.subjectId === 'string') {
        filters.subjectId = req.query.subjectId === 'none' ? null : req.query.subjectId
      }

      if (req.query.completed !== undefined) {
        // En HTTP, los query params siempre llegan como string: "true" o "false"
        filters.completed = req.query.completed === 'true'
      }

      if (req.query.priority !== undefined) {
        // `as Priority` no comprueba nada en tiempo de ejecución: primero
        // verificamos que el texto sea uno de los valores permitidos.
        if (!VALID_PRIORITIES.includes(req.query.priority as Priority)) {
          sendResult(res, err(new ValidationError(`Prioridad inválida. Debe ser una de: ${VALID_PRIORITIES.join(', ')}`)))
          return
        }
        filters.priority = req.query.priority as Priority
      }

      sendResult(res, await this.taskService.getAllTasks(filters, req.userId))
    } catch (error) {
      next(error)
    }
  }

  // GET /api/tasks/archived -> 200 con las archivadas (deletableAt, readyToDelete)
  getArchived = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      sendResult(res, await this.taskService.getArchivedTasks(req.userId))
    } catch (error) {
      next(error)
    }
  }

  // POST /api/tasks/:id/confirm -> 200 con la tarea; 404 si no existe; 409 si no está archivada.
  // POST (y no PATCH) porque es una ACCIÓN sobre el recurso, no enviar campos.
  confirm = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      sendResult(res, await this.taskService.confirmTask(req.params.id, req.userId))
    } catch (error) {
      next(error)
    }
  }

  // GET /api/tasks/:id
  getById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      sendResult(res, await this.taskService.getTaskById(req.params.id, req.userId))
    } catch (error) {
      next(error)
    }
  }

  // POST /api/tasks
  create = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      sendResult(res, await this.taskService.createTask(req.body, req.userId), 201)
    } catch (error) {
      next(error)
    }
  }

  // PUT /api/tasks/:id
  update = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      sendResult(res, await this.taskService.updateTask(req.params.id, req.body, req.userId))
    } catch (error) {
      next(error)
    }
  }

  // PATCH /api/tasks/:id/toggle
  // PATCH se usa para modificaciones parciales o acciones específicas sobre el recurso
  toggle = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      sendResult(res, await this.taskService.toggleTaskCompleted(req.params.id, req.userId))
    } catch (error) {
      next(error)
    }
  }

  // PATCH /api/tasks/reassign-subject → 200 { moved: n }
  reassignSubject = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      sendResult(res, await this.taskService.reassignSubject(req.body, req.userId))
    } catch (error) {
      next(error)
    }
  }

  // DELETE /api/tasks/:id
  delete = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      // 204 No Content indica que la acción se completó y no hay cuerpo de respuesta
      sendResult(res, await this.taskService.deleteTask(req.params.id, req.userId), 204)
    } catch (error) {
      next(error)
    }
  }
}
