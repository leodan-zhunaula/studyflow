// =============================================================================
// controllers/subject.controller.ts — Controlador HTTP (Materias / Etiquetas)
// =============================================================================
// Mismo esquema que TaskController: Result del servicio → sendResult; el
// try/catch queda solo para errores inesperados.
// -----------------------------------------------------------------------------

import type { Request, Response, NextFunction } from 'express'
import type { SubjectService } from '../services/subject.service.js'
import type { DeleteSubjectOptions } from '../types/index.js'
import { ValidationError } from '../errors/AppError.js'
import { err } from '../shared/result.js'
import { sendResult } from './sendResult.js'
import { QUERY_ID_FORMAT } from '../middlewares/queryGuard.js'

export class SubjectController {
  constructor(private subjectService: SubjectService) {}

  // GET /api/subjects
  getAll = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      sendResult(res, await this.subjectService.getAllSubjects(req.userId))
    } catch (error) {
      next(error)
    }
  }

  // GET /api/subjects/:id
  getById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      sendResult(res, await this.subjectService.getSubjectById(req.params.id, req.userId))
    } catch (error) {
      next(error)
    }
  }

  // POST /api/subjects
  create = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      sendResult(res, await this.subjectService.createSubject(req.body, req.userId), 201)
    } catch (error) {
      next(error)
    }
  }

  // PUT /api/subjects/:id
  update = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      sendResult(res, await this.subjectService.updateSubject(req.params.id, req.body, req.userId))
    } catch (error) {
      next(error)
    }
  }

  // DELETE /api/subjects/:id                    -> 409 si tiene tareas
  // DELETE /api/subjects/:id?tasks=unassign      -> sus tareas quedan «Sin materia»
  // DELETE /api/subjects/:id?tasks=merge&into=ID -> sus tareas pasan a la materia ID
  // La opción va en la query (y no en un cuerpo JSON) porque muchos clientes y
  // proxies ignoran el cuerpo de un DELETE.
  delete = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      // `allowQuery('tasks', 'into')` en la ruta ya rechazó otros parámetros
      // y los repetidos; aquí validamos la combinación (CP-003).
      const { tasks, into } = req.query as Record<string, string | undefined>
      if (into !== undefined && tasks !== 'merge') {
        sendResult(res, err(new ValidationError("'into' solo se usa con tasks=merge.")))
        return
      }
      let options: DeleteSubjectOptions = {}
      if (tasks === 'unassign') {
        options = { tasks: 'unassign' }
      } else if (tasks === 'merge') {
        if (into === undefined || !QUERY_ID_FORMAT.test(into)) {
          sendResult(res, err(new ValidationError("Con tasks=merge indica en 'into' el id de la materia destino.")))
          return
        }
        options = { tasks: 'merge', intoSubjectId: into }
      } else if (tasks !== undefined) {
        sendResult(res, err(new ValidationError("Opción 'tasks' inválida. Usa 'unassign' o 'merge'.")))
        return
      }
      sendResult(res, await this.subjectService.deleteSubject(req.params.id, options, req.userId), 204)
    } catch (error) {
      next(error)
    }
  }
}
