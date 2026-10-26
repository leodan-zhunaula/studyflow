// =============================================================================
// controllers/subject.controller.ts — Controlador HTTP (Materias / Etiquetas)
// =============================================================================
// Mismo esquema que TaskController: Result del servicio → sendResult; el
// try/catch queda solo para errores inesperados.
// -----------------------------------------------------------------------------

import type { Request, Response, NextFunction } from 'express'
import type { SubjectService } from '../services/subject.service.js'
import { sendResult } from './sendResult.js'

export class SubjectController {
  constructor(private subjectService: SubjectService) {}

  // GET /api/subjects
  getAll = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      sendResult(res, await this.subjectService.getAllSubjects())
    } catch (error) {
      next(error)
    }
  }

  // GET /api/subjects/:id
  getById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      sendResult(res, await this.subjectService.getSubjectById(req.params.id))
    } catch (error) {
      next(error)
    }
  }

  // POST /api/subjects
  create = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      sendResult(res, await this.subjectService.createSubject(req.body), 201)
    } catch (error) {
      next(error)
    }
  }

  // PUT /api/subjects/:id
  update = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      sendResult(res, await this.subjectService.updateSubject(req.params.id, req.body))
    } catch (error) {
      next(error)
    }
  }

  // DELETE /api/subjects/:id
  delete = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      sendResult(res, await this.subjectService.deleteSubject(req.params.id), 204)
    } catch (error) {
      next(error)
    }
  }
}
