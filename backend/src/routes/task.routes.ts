// =============================================================================
// routes/task.routes.ts — Rutas HTTP de Tareas
// =============================================================================
// Define los endpoints CRUD de la API REST para las tareas.
// -----------------------------------------------------------------------------

import { Router } from 'express'
import { allowQuery } from '../middlewares/queryGuard.js'
import type { TaskController } from '../controllers/task.controller.js'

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
  router.get('/archived', allowQuery(), controller.getArchived)

  // GET /api/tasks/:id -> Obtener una tarea por su id
  router.get('/:id', allowQuery(), controller.getById)

  // POST /api/tasks -> Crear una nueva tarea
  router.post('/', allowQuery(), controller.create)

  // PUT /api/tasks/:id -> Actualizar una tarea existente
  router.put('/:id', allowQuery(), controller.update)

  // PATCH /api/tasks/:id/toggle -> Marcar/desmarcar tarea como hecha
  router.patch('/:id/toggle', allowQuery(), controller.toggle)

  // POST /api/tasks/:id/confirm -> Sacar una tarea del archivo (y que no se vuelva a archivar)
  router.post('/:id/confirm', allowQuery(), controller.confirm)

  // DELETE /api/tasks/:id -> Eliminar una tarea (si es de Moodle, no se reimporta)
  router.delete('/:id', allowQuery(), controller.delete)

  return router
}
