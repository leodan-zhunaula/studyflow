// =============================================================================
// controllers/subject.controller.ts — Controlador HTTP (Materias / Etiquetas)
// =============================================================================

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

  // POST /api/subjects
  create = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const created = await this.subjectService.createSubject(req.body)
      res.status(201).json(created)
    } catch (error) {
      next(error)
    }
  }

  // PUT /api/subjects/:id
  update = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { id } = req.params
      const updated = await this.subjectService.updateSubject(id, req.body)
      res.status(200).json(updated)
    } catch (error) {
      next(error)
    }
  }

  // DELETE /api/subjects/:id
  delete = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { id } = req.params
      await this.subjectService.deleteSubject(id)
      res.status(204).send()
    } catch (error) {
      next(error)
    }
  }
}
