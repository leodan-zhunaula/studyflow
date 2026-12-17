// =============================================================================
// routes/index.ts — Enrutador principal y Composición de dependencias
// =============================================================================
// ¿QUÉ ES LA RAÍZ DE COMPOSICIÓN (Composition Root)?
// Es el único lugar donde instanciamos las clases reales:
// 1. Creamos los Repositorios.
// 2. Inyectamos los Repositorios en los Servicios.
// 3. Inyectamos los Servicios en los Controladores.
// 4. Conectamos los Controladores a las Rutas.
//
// Al hacerlo todo aquí, cada clase es independiente y comprobable por separado.
// -----------------------------------------------------------------------------

import { Router } from 'express'
import type { Repositories } from '../repositories/index.js'
import { SubjectService } from '../services/subject.service.js'
import { SettingsService } from '../services/settings.service.js'
import { TaskService } from '../services/task.service.js'
import { SettingsController } from '../controllers/settings.controller.js'
import { SubjectController } from '../controllers/subject.controller.js'
import { TaskController } from '../controllers/task.controller.js'
import { MoodleController } from '../controllers/moodle.controller.js'
import { ReviewController } from '../controllers/review.controller.js'
import { CourseController } from '../controllers/course.controller.js'
import { fetchFeed } from '../services/ics.downloader.js'
import { MoodleSyncService, parseCourseNames, type FeedFetcher } from '../services/moodle.service.js'
import { ReviewService } from '../services/review.service.js'
import { CourseService } from '../services/course.service.js'
import { ENV } from '../config/env.js'
import { isUuid } from '../db/pool.js'
import { createActiveUserMiddleware } from '../middlewares/activeUser.js'
import { createMoodleRouter, createDevRouter } from './moodle.routes.js'
import type { RateLimitOptions } from '../middlewares/rateLimit.js'
import { createReviewRouter } from './review.routes.js'
import { createSettingsRouter } from './settings.routes.js'
import { createStatsRouter } from './stats.routes.js'
import { StatsController } from '../controllers/stats.controller.js'
import { StatsService } from '../services/stats.service.js'
import { createSubjectRouter } from './subject.routes.js'
import { createTaskRouter } from './task.routes.js'

// Opciones inyectables: por defecto salen de ENV; las pruebas pasan las suyas
// (un fetcher falso y una URL ficticia) para no depender de red ni de .env.
export interface ApiOptions {
  moodleIcalUrl?: string
  moodleFetcher?: FeedFetcher
  // 'codigo=Nombre;codigo2=Nombre 2' (ver parseCourseNames).
  moodleCourseNames?: string
  moodleEncryptionKey?: string
  enableDevRoutes?: boolean
  // Reloj para el archivo de Moodle (las pruebas lo fijan).
  now?: () => Date
  // Cuenta activa por defecto (transición hasta el módulo de autenticación).
  defaultUserId?: string
  // Límite de descargas de Moodle por cuenta (las pruebas lo ajustan).
  moodleRateLimit?: RateLimitOptions
}

export function createApiRouter(
  {
    subjects: subjectRepository,
    tasks: taskRepository,
    settings: settingsRepository,
    moodleConnections: moodleConnectionRepository,
    review: reviewRepository,
    courses: courseRepository,
    stats: statsRepository,
    taskChanges: taskChangeRepository,
  }: Repositories,
  {
    moodleIcalUrl = ENV.MOODLE_ICAL_URL,
    moodleFetcher,
    moodleCourseNames = ENV.MOODLE_COURSE_NAMES,
    moodleEncryptionKey = ENV.MOODLE_ENCRYPTION_KEY,
    enableDevRoutes = ENV.NODE_ENV !== 'production',
    now = () => new Date(),
    defaultUserId = ENV.DEFAULT_USER_ID,
    moodleRateLimit,
  }: ApiOptions = {},
): Router {
  if (!isUuid(defaultUserId)) {
    throw new Error(`DEFAULT_USER_ID inválido: '${defaultUserId}'. Debe ser un UUID.`)
  }
  const router = Router()

  // 1. Los repositorios llegan DE FUERA (en memoria o PostgreSQL: lo decide quien
  // crea la app, server.ts o las pruebas). Aquí ya no sabemos cuál es.

  // 2. Instanciamos Servicios inyectando repositorios
  const subjectService = new SubjectService(subjectRepository, taskRepository, reviewRepository, courseRepository)
  const taskService = new TaskService(taskRepository, subjectRepository, now, reviewRepository, settingsRepository, taskChangeRepository)
  const settingsService = new SettingsService(settingsRepository)

  // 3. Instanciamos Controladores inyectando servicios
  const subjectController = new SubjectController(subjectService)
  const taskController = new TaskController(taskService)
  const settingsController = new SettingsController(settingsService)
  const reviewService = new ReviewService(
    reviewRepository,
    taskRepository,
    subjectRepository,
    settingsRepository,
    now,
    courseRepository,
    taskChangeRepository,
  )
  const courseController = new CourseController(new CourseService(courseRepository, subjectRepository))
  const reviewController = new ReviewController(reviewService)
  // Descarga segura por defecto; http://localhost solo cuando hay rutas de desarrollo.
  const fetcher = moodleFetcher ?? ((url: string) => fetchFeed(url, { allowLocalHttp: enableDevRoutes }))
  const moodleService = new MoodleSyncService(
    moodleIcalUrl,
    fetcher,
    taskRepository,
    subjectService,
    parseCourseNames(moodleCourseNames),
    enableDevRoutes,
    now,
    moodleConnectionRepository,
    moodleEncryptionKey,
    reviewRepository,
    reviewService,
    courseRepository,
    settingsRepository,
  )
  const moodleController = new MoodleController(moodleService)

  // 4. Endpoint de salud (Health Check) para verificar que el API está viva
  router.get('/health', (_req, res) => {
    res.status(200).json({ status: 'ok', timestamp: new Date().toISOString() })
  })

  // 5. Cuenta activa (por defecto hasta tener sesiones) y sub-enrutadores
  router.use(createActiveUserMiddleware(defaultUserId))
  router.use('/subjects', createSubjectRouter(subjectController))
  router.use('/tasks', createTaskRouter(taskController))
  router.use('/settings', createSettingsRouter(settingsController))
  router.use('/stats', createStatsRouter(new StatsController(new StatsService(statsRepository, taskRepository, reviewRepository))))
  router.use('/moodle', createMoodleRouter(moodleController, moodleRateLimit, courseController))
  router.use('/review', createReviewRouter(reviewController))
  if (enableDevRoutes) router.use('/dev', createDevRouter())

  return router
}
