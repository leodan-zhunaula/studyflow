// =============================================================================
// routes/subject.routes.ts — Rutas HTTP de Materias / Etiquetas
// =============================================================================

import { Router } from 'express'
import { allowQuery } from '../middlewares/queryGuard.js'
import { reportIgnoredFields } from '../middlewares/ignoredFields.js'
import { subjectBodySchema } from '../schemas/subject.schema.js'
import type { SubjectController } from '../controllers/subject.controller.js'

export function createSubjectRouter(controller: SubjectController): Router {
  const router = Router()

  // GET /api/subjects -> Lista todas las materias
  router.get('/', allowQuery(), controller.getAll)

  // GET /api/subjects/:id -> Detalle de una materia
  router.get('/:id', allowQuery(), controller.getById)

  // POST /api/subjects -> Crear una materia/etiqueta
  router.post('/', allowQuery(), reportIgnoredFields(subjectBodySchema), controller.create)

  // PUT /api/subjects/:id -> Modificar materia/etiqueta
  router.put('/:id', allowQuery(), reportIgnoredFields(subjectBodySchema), controller.update)

  // DELETE /api/subjects/:id -> Borrar materia/etiqueta
  router.delete('/:id', allowQuery('tasks', 'into'), controller.delete)

  return router
}
