// controllers/stats.controller.ts — Controlador HTTP de GET /api/stats (CP-011)
import type { NextFunction, Request, Response } from 'express'
import type { StatsService } from '../services/stats.service.js'
import { sendResult } from './sendResult.js'

export class StatsController {
  constructor(private statsService: StatsService) {}

  get = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      sendResult(res, await this.statsService.getStats(req.userId))
    } catch (error) {
      next(error)
    }
  }
}
