// =============================================================================
// routes/moodle.routes.ts — Rutas HTTP de la integración con Moodle
// =============================================================================

import { readFile } from 'node:fs/promises'
import { Router } from 'express'
import type { MoodleController } from '../controllers/moodle.controller.js'

// El fixture vive en backend/fixtures; esta ruta funciona igual desde src/ (tsx)
// y desde dist/ (compilado) porque ambos están a la misma profundidad.
const SAMPLE_FEED = new URL('../../fixtures/moodle-sample.ics', import.meta.url)

export function createMoodleRouter(controller: MoodleController): Router {
  const router = Router()
  router.get('/status', controller.status)
  router.get('/connection', controller.getConnection)
  router.put('/connection', controller.setConnection)
  router.post('/connection/test', controller.testConnection)
  router.delete('/connection', controller.deleteConnection)
  router.post('/sync', controller.sync)
  return router
}

// Feed FALSO de calendario para probar sin Moodle real. Solo se monta fuera de
// producción (ver routes/index.ts).
export function createDevRouter(): Router {
  const router = Router()
  router.get('/moodle-sample.ics', async (_req, res, next) => {
    try {
      res.type('text/calendar').send(await readFile(SAMPLE_FEED, 'utf-8'))
    } catch (error) {
      next(error)
    }
  })
  return router
}
