// =============================================================================
// routes/subject.routes.ts — Rutas HTTP de Materias / Etiquetas
// =============================================================================

import { Router } from 'express'
import type { SubjectController } from '../controllers/subject.controller.js'

export function createSubjectRouter(controller: SubjectController): Router {
  const router = Router()

  // GET /api/subjects -> Lista todas las materias
  router.get('/', controller.getAll)

  // GET /api/subjects/:id -> Detalle de una materia
  router.get('/:id', controller.getById)

  // POST /api/subjects -> Crear una materia/etiqueta
  router.post('/', controller.create)

  // PUT /api/subjects/:id -> Modificar materia/etiqueta
  router.put('/:id', controller.update)

  // DELETE /api/subjects/:id -> Borrar materia/etiqueta
  router.delete('/:id', controller.delete)

  return router
}
