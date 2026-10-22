// =============================================================================
// controllers/subject.controller.ts — Controlador HTTP (Materias)
// =============================================================================
// ¿QUÉ HACE UN CONTROLADOR?
// Es el adaptador entre el protocolo HTTP (Express) y tu lógica (Servicio):
// 1. Lee los datos que llegan en la petición (`req.params`, `req.body`, `req.query`).
// 2. Invoca al método correspondiente del servicio.
// 3. Devuelve la respuesta HTTP con el código de estado adecuado (`res.status(...).json(...)`).
// 4. Si algo falla, pasa el error a `next(error)` para que el middleware lo procese.
// -----------------------------------------------------------------------------

import type { Request, Response, NextFunction } from 'express'
import type { SubjectService } from '../services/subject.service.js'

export class SubjectController {
  constructor(private subjectService: SubjectService) {}

  // GET /api/subjects
  getAll = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const subjects = await this.subjectService.getAllSubjects()
      res.status(200).json(subjects)
    } catch (error) {
      next(error)
    }
  }

  // GET /api/subjects/:id
  getById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { id } = req.params
      const subject = await this.subjectService.getSubjectById(id)
      res.status(200).json(subject)
    } catch (error) {
      next(error)
    }
  }
}
