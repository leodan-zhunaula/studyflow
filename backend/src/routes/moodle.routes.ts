// =============================================================================
// routes/moodle.routes.ts — Rutas HTTP de la integración con Moodle
// =============================================================================

import { readFile } from 'node:fs/promises'
import { Router } from 'express'
import { allowQuery } from '../middlewares/queryGuard.js'
import { reportIgnoredFields } from '../middlewares/ignoredFields.js'
import { courseRuleSchema, moodleConnectionSchema } from '../schemas/moodle.schema.js'
import { rateLimitPerAccount, type RateLimitOptions } from '../middlewares/rateLimit.js'
import type { MoodleController } from '../controllers/moodle.controller.js'
import type { CourseController } from '../controllers/course.controller.js'

// El fixture vive en backend/fixtures; esta ruta funciona igual desde src/ (tsx)
// y desde dist/ (compilado) porque ambos están a la misma profundidad.
const SAMPLE_FEED = new URL('../../fixtures/moodle-sample.ics', import.meta.url)

// Por defecto, 10 descargas por cuenta y minuto entre guardar, probar y sincronizar.
export const DEFAULT_MOODLE_RATE_LIMIT: RateLimitOptions = { max: 10, windowMs: 60_000 }

export function createMoodleRouter(
  controller: MoodleController,
  rateLimit: RateLimitOptions = DEFAULT_MOODLE_RATE_LIMIT,
  courseController?: CourseController,
): Router {
  const router = Router()
  // UN solo contador compartido por las tres rutas que descargan de internet:
  // si cada una tuviera el suyo, el tope real sería el triple.
  const limitDownloads = rateLimitPerAccount(rateLimit)
  // El estado de la conexión se lee SOLO con GET /status. A propósito NO existe
  // GET /connection: la URL del calendario es de solo escritura (se guarda
  // cifrada y nunca se devuelve). Decisión de Leo, 2026-12-14 (CP-002).
  router.get('/status', allowQuery(), controller.status)
  router.put('/connection', allowQuery(), reportIgnoredFields(moodleConnectionSchema), limitDownloads, controller.setConnection)
  router.post('/connection/test', allowQuery(), limitDownloads, controller.testConnection)
  router.delete('/connection', allowQuery(), controller.deleteConnection)
  router.post('/sync', allowQuery(), limitDownloads, controller.sync)
  // Reglas por curso (D-07): no descargan nada, así que no comparten el límite.
  if (courseController) {
    router.get('/courses', allowQuery(), courseController.list)
    router.put('/courses/:code', allowQuery(), reportIgnoredFields(courseRuleSchema), courseController.put)
  }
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
