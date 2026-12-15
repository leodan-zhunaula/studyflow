// =============================================================================
// routes/task.routes.ts — Rutas HTTP de Tareas
// =============================================================================
// Define los endpoints CRUD de la API REST para las tareas.
// -----------------------------------------------------------------------------

import { Router, type RequestHandler } from 'express'
import { allowQuery } from '../middlewares/queryGuard.js'
import { reportIgnoredFields } from '../middlewares/ignoredFields.js'
import { taskBodySchema } from '../schemas/task.schema.js'
import type { TaskController } from '../controllers/task.controller.js'

// CP-006: el archivo de 2 días (v0.2) se reemplazó por Revisión. Estas rutas siguen
// respondiendo para no romper al frontend que aún las use, pero avisan con las
// cabeceras estándar `Deprecation` y `Link` (sucesor). Cuando el frontend deje de
// llamarlas se borran del backend.
const deprecatedInFavorOfReview: RequestHandler = (_req, res, next) => {
  res.setHeader('Deprecation', 'true')
  res.setHeader('Link', '</api/review>; rel="successor-version"')
  next()
}

export function createTaskRouter(controller: TaskController): Router {
  const router = Router()

  // GET /api/tasks -> Obtener tareas (soporta ?subjectId=...&completed=...&priority=...)
  router.get('/', allowQuery('subjectId', 'completed', 'priority'), controller.getAll)

  // PATCH /api/tasks/reassign-subject -> Mover todas las tareas de una materia
  // a otra. Body: { fromSubjectId, toSubjectId }. Va ANTES de las rutas con
  // `/:id` por claridad: Express prueba las rutas en orden de declaración.
  router.patch('/reassign-subject', allowQuery(), controller.reassignSubject)

  // GET /api/tasks/archived -> Tareas archivadas (revisión de Moodle). ANTES de
  // `/:id`: si no, Express entendería 'archived' como un id.
  router.get('/archived', allowQuery(), deprecatedInFavorOfReview, controller.getArchived)

  // GET /api/tasks/:id -> Obtener una tarea por su id
  router.get('/:id', allowQuery(), controller.getById)

  // POST /api/tasks -> Crear una nueva tarea
  router.post('/', allowQuery(), reportIgnoredFields(taskBodySchema), controller.create)

  // PUT /api/tasks/:id -> Actualizar una tarea existente
  router.put('/:id', allowQuery(), reportIgnoredFields(taskBodySchema), controller.update)

  // PATCH /api/tasks/:id/toggle -> Marcar/desmarcar tarea como hecha
  router.patch('/:id/toggle', allowQuery(), controller.toggle)

  // POST /api/tasks/:id/confirm -> Sacar una tarea del archivo (y que no se vuelva a archivar)
  router.post('/:id/confirm', allowQuery(), deprecatedInFavorOfReview, controller.confirm)

  // DELETE /api/tasks/:id -> Eliminar una tarea (si es de Moodle, no se reimporta)
  router.delete('/:id', allowQuery(), controller.delete)

  return router
}
