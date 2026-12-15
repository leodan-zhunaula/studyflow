// =============================================================================
// routes/review.routes.ts — Rutas para /api/review (Revisión v0.4)
// =============================================================================

import { Router } from 'express'
import { allowQuery } from '../middlewares/queryGuard.js'
import { reportIgnoredFields } from '../middlewares/ignoredFields.js'
import { reviewResolveSchema } from '../schemas/moodle.schema.js'
import type { ReviewController } from '../controllers/review.controller.js'

export function createReviewRouter(controller: ReviewController): Router {
  const router = Router()

  router.get('/', allowQuery('type'), controller.list)
  router.post('/:id/resolve', allowQuery(), reportIgnoredFields(reviewResolveSchema), controller.resolve)

  return router
}
