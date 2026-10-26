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
import { InMemorySubjectRepository } from '../repositories/subject.repository.js'
import { InMemoryTaskRepository } from '../repositories/task.repository.js'
import { SubjectService } from '../services/subject.service.js'
import { TaskService } from '../services/task.service.js'
import { SubjectController } from '../controllers/subject.controller.js'
import { TaskController } from '../controllers/task.controller.js'
import { createSubjectRouter } from './subject.routes.js'
import { createTaskRouter } from './task.routes.js'

export function createApiRouter(): Router {
  const router = Router()

  // 1. Instanciamos Repositorios (en memoria)
  const subjectRepository = new InMemorySubjectRepository()
  const taskRepository = new InMemoryTaskRepository()

  // 2. Instanciamos Servicios inyectando repositorios
  const subjectService = new SubjectService(subjectRepository, taskRepository)
  const taskService = new TaskService(taskRepository, subjectRepository)

  // 3. Instanciamos Controladores inyectando servicios
  const subjectController = new SubjectController(subjectService)
  const taskController = new TaskController(taskService)

  // 4. Endpoint de salud (Health Check) para verificar que el API está viva
  router.get('/health', (_req, res) => {
    res.status(200).json({ status: 'ok', timestamp: new Date().toISOString() })
  })

  // 5. Conectamos los sub-enrutadores bajo sus prefijos
  router.use('/subjects', createSubjectRouter(subjectController))
  router.use('/tasks', createTaskRouter(taskController))

  return router
}
