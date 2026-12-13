// =============================================================================
// repositories/index.ts — Fábricas de repositorios
// =============================================================================
// Agrupa los dos repositorios que necesita la aplicación y ofrece dos formas de
// crearlos. Elegir una u otra es lo ÚNICO que cambia entre "datos en RAM" y
// "datos en PostgreSQL": servicios, controladores y rutas ni se enteran.
// -----------------------------------------------------------------------------

import type { Pool } from 'pg'
import { ENV } from '../config/env.js'
import { InMemorySubjectRepository, type ISubjectRepository } from './subject.repository.js'
import { InMemoryTaskRepository, type ITaskRepository } from './task.repository.js'
import { PgSubjectRepository } from './pg.subject.repository.js'
import { PgTaskRepository } from './pg.task.repository.js'

export interface Repositories {
  subjects: ISubjectRepository
  tasks: ITaskRepository
}

export function createInMemoryRepositories(defaultUserId: string = ENV.DEFAULT_USER_ID): Repositories {
  return {
    subjects: new InMemorySubjectRepository(defaultUserId),
    tasks: new InMemoryTaskRepository(defaultUserId),
  }
}

export function createPgRepositories(pool: Pool): Repositories {
  return { subjects: new PgSubjectRepository(pool), tasks: new PgTaskRepository(pool) }
}
