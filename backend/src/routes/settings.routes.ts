// =============================================================================
// routes/settings.routes.ts — Rutas para /api/settings
// =============================================================================

import { Router } from 'express'
import { allowQuery } from '../middlewares/queryGuard.js'
import { reportIgnoredFields } from '../middlewares/ignoredFields.js'
<<<<<<< HEAD
import { reminderDeliveryKnownFields, settingsUpdateSchema } from '../schemas/settings.schema.js'
=======
import { settingsNestedFields, settingsUpdateSchema } from '../schemas/settings.schema.js'
>>>>>>> develop
import type { SettingsController } from '../controllers/settings.controller.js'

export function createSettingsRouter(controller: SettingsController): Router {
  const router = Router()

  router.get('/', allowQuery(), controller.get)
<<<<<<< HEAD
  router.put('/', allowQuery(), reportIgnoredFields(settingsUpdateSchema, { reminderDelivery: reminderDeliveryKnownFields }), controller.update)
=======
  router.put('/', allowQuery(), reportIgnoredFields(settingsUpdateSchema, settingsNestedFields), controller.update)
>>>>>>> develop

  return router
}
