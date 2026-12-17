// routes/stats.routes.ts — GET /api/stats (CP-011)
import { Router } from 'express'
import { allowQuery } from '../middlewares/queryGuard.js'
import type { StatsController } from '../controllers/stats.controller.js'

export function createStatsRouter(controller: StatsController): Router {
  const router = Router()
  router.get('/', allowQuery(), controller.get)
  return router
}
