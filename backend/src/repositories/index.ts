// =============================================================================
// repositories/index.ts — Fábricas de repositorios
// =============================================================================
// Agrupa los dos repositorios que necesita la aplicación y ofrece dos formas de
// crearlos. Elegir una u otra es lo ÚNICO que cambia entre "datos en RAM" y
// "datos en PostgreSQL": servicios, controladores y rutas ni se enteran.
// -----------------------------------------------------------------------------

import type { Pool } from 'pg'
import { ENV } from '../config/env.js'
import { InMemoryMoodleConnectionRepository, type IMoodleConnectionRepository } from './moodleConnection.repository.js'
import { PgMoodleConnectionRepository } from './pg.moodleConnection.repository.js'
import { InMemorySettingsRepository, type ISettingsRepository } from './settings.repository.js'
import { PgSettingsRepository } from './pg.settings.repository.js'
import { InMemorySubjectRepository, type ISubjectRepository } from './subject.repository.js'
import { InMemoryTaskRepository, type ITaskRepository } from './task.repository.js'
import { InMemoryCourseRepository, type ICourseRepository } from './course.repository.js'
import { PgCourseRepository } from './pg.course.repository.js'
import { InMemoryReviewRepository, type IReviewRepository } from './review.repository.js'
import { PgReviewRepository } from './pg.review.repository.js'
import { PgSubjectRepository } from './pg.subject.repository.js'
import { PgTaskRepository } from './pg.task.repository.js'
import { InMemoryStatsRepository, type IStatsRepository } from './stats.repository.js'
import { PgStatsRepository } from './pg.stats.repository.js'
import { InMemoryTaskChangeRepository, type ITaskChangeRepository } from './taskChange.repository.js'
import { PgTaskChangeRepository } from './pg.taskChange.repository.js'

export interface Repositories {
  subjects: ISubjectRepository
  tasks: ITaskRepository
  settings: ISettingsRepository
  moodleConnections: IMoodleConnectionRepository
  review: IReviewRepository
  courses: ICourseRepository
  stats: IStatsRepository
  taskChanges: ITaskChangeRepository
}

export function createInMemoryRepositories(defaultUserId: string = ENV.DEFAULT_USER_ID): Repositories {
  const tasks = new InMemoryTaskRepository(defaultUserId)
  return {
    subjects: new InMemorySubjectRepository(defaultUserId),
    tasks,
    settings: new InMemorySettingsRepository(),
    moodleConnections: new InMemoryMoodleConnectionRepository(),
    review: new InMemoryReviewRepository(),
    courses: new InMemoryCourseRepository(),
    stats: new InMemoryStatsRepository(tasks),
    taskChanges: new InMemoryTaskChangeRepository(),
  }
}

export function createPgRepositories(pool: Pool): Repositories {
  return {
    subjects: new PgSubjectRepository(pool),
    tasks: new PgTaskRepository(pool),
    settings: new PgSettingsRepository(pool),
    moodleConnections: new PgMoodleConnectionRepository(pool),
    review: new PgReviewRepository(pool),
    courses: new PgCourseRepository(pool),
    stats: new PgStatsRepository(pool),
    taskChanges: new PgTaskChangeRepository(pool),
  }
}
