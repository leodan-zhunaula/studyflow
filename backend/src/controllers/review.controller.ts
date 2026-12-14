// =============================================================================
// controllers/review.controller.ts — Controlador HTTP (Revisión v0.4)
// =============================================================================

import type { NextFunction, Request, Response } from 'express'
import type { ReviewService } from '../services/review.service.js'
import { sendResult } from './sendResult.js'

export class ReviewController {
  constructor(private reviewService: ReviewService) {}

  // GET /api/review?type=... -> ReviewItem[] abiertos, más antiguos primero
  list = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      sendResult(res, await this.reviewService.list(req.query.type, req.userId))
    } catch (error) {
      next(error)
    }
  }

  // POST /api/review/:id/resolve -> { resolved: ReviewItem, task: Task | null }
  resolve = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      sendResult(res, await this.reviewService.resolve(String(req.params.id), req.body, req.userId))
    } catch (error) {
      next(error)
    }
  }
}
