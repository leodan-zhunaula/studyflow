// =============================================================================
// routes/subject.routes.ts — Rutas HTTP de Materias / Etiquetas
// =============================================================================

import { Router } from 'express'
import { allowQuery } from '../middlewares/queryGuard.js'
import type { SubjectController } from '../controllers/subject.controller.js'

export function createSubjectRouter(controller: SubjectController): Router {
  const router = Router()

  // GET /api/subjects -> Lista todas las materias
  router.get('/', allowQuery(), controller.getAll)

  // GET /api/subjects/:id -> Detalle de una materia
  router.get('/:id', allowQuery(), controller.getById)

  // POST /api/subjects -> Crear una materia/etiqueta
  router.post('/', allowQuery(), controller.create)

  // PUT /api/subjects/:id -> Modificar materia/etiqueta
  router.put('/:id', allowQuery(), controller.update)

  // DELETE /api/subjects/:id -> Borrar materia/etiqueta
  router.delete('/:id', allowQuery('tasks', 'into'), controller.delete)

  return router
}
