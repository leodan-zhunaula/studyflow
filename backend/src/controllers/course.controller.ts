// =============================================================================
// controllers/course.controller.ts — Controlador HTTP (reglas por curso de Moodle)
// =============================================================================

import type { NextFunction, Request, Response } from 'express'
import type { CourseService } from '../services/course.service.js'
import { sendResult } from './sendResult.js'

export class CourseController {
  constructor(private courseService: CourseService) { }

  // GET /api/moodle/courses -> Array<{ code, subjectId, policy }>
  list = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      sendResult(res, await this.courseService.list(req.userId))
    } catch (error) {
      next(error)
    }
  }

  // PUT /api/moodle/courses/:code -> { code, subjectId, policy }
  put = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      sendResult(res, await this.courseService.put(req.params.code, req.body, req.userId))
    } catch (error) {
      next(error)
    }
  }
}
