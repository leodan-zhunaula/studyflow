// =============================================================================
// routes/subject.routes.ts — Rutas HTTP de Materias
// =============================================================================
// Asocia cada verbo HTTP y URL con la función del controlador correspondiente.
// Usamos una función que recibe el controlador: esto mantiene el enrutador desacoplado.
// -----------------------------------------------------------------------------

import { Router } from 'express'
import type { SubjectController } from '../controllers/subject.controller.js'

export function createSubjectRouter(controller: SubjectController): Router {
  const router = Router()

  // GET /api/subjects -> Lista todas las materias
  router.get('/', controller.getAll)

  // GET /api/subjects/:id -> Detalle de una materia
  router.get('/:id', controller.getById)

  return router
}
