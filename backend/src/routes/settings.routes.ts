// =============================================================================
// routes/settings.routes.ts — Rutas para /api/settings
// =============================================================================

import { Router } from 'express'
import type { SettingsController } from '../controllers/settings.controller.js'

export function createSettingsRouter(controller: SettingsController): Router {
  const router = Router()

  router.get('/', controller.get)
  router.put('/', controller.update)

  return router
}
