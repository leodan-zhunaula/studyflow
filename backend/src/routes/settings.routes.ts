// =============================================================================
// routes/settings.routes.ts — Rutas para /api/settings
// =============================================================================

import { Router } from 'express'
import { allowQuery } from '../middlewares/queryGuard.js'
import type { SettingsController } from '../controllers/settings.controller.js'

export function createSettingsRouter(controller: SettingsController): Router {
  const router = Router()

  router.get('/', allowQuery(), controller.get)
  router.put('/', allowQuery(), controller.update)

  return router
}
