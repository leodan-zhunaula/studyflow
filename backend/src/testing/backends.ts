// =============================================================================
// testing/backends.ts — Repositorios para las pruebas: memoria y PostgreSQL
// =============================================================================
// Las pruebas de integración corren con el repositorio en memoria y, si defines
// TEST_DATABASE_URL, también con PostgreSQL REAL en un esquema temporal que se
// borra al terminar (tus datos de `public` no se tocan). Así se comprueba que
// los dos se comportan igual.
// -----------------------------------------------------------------------------

import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { Pool } from 'pg'
import { createInMemoryRepositories, createPgRepositories, type Repositories } from '../repositories/index.js'

export const TEST_DB_URL = process.env.TEST_DATABASE_URL
export const USER_A = '00000000-0000-4000-8000-0000000000a1'
export const USER_B = '00000000-0000-4000-8000-0000000000b2'

export interface TestBackend {
  name: string
  enabled: boolean
  beforeAll: () => Promise<void>
  afterAll: () => Promise<void>
  // Repositorios VACÍOS (PostgreSQL) o con los datos de ejemplo (memoria).
  fresh: () => Promise<Repositories>
}

export function createTestBackends(): TestBackend[] {
  let admin: Pool | undefined
  let pool: Pool | undefined
  const schema = `test_${randomUUID().replaceAll('-', '').slice(0, 12)}`
  return [
    {
      name: 'memoria',
      enabled: true,
      beforeAll: async () => undefined,
      afterAll: async () => undefined,
      fresh: async () => createInMemoryRepositories(USER_A),
    },
    {
      name: 'PostgreSQL',
      enabled: Boolean(TEST_DB_URL),
      beforeAll: async () => {
        admin = new Pool({ connectionString: TEST_DB_URL })
        await admin.query(`CREATE SCHEMA ${schema}`)
        pool = new Pool({ connectionString: TEST_DB_URL, options: `-c search_path=${schema}` })
        await pool.query(readFileSync(new URL('../../db/schema.sql', import.meta.url), 'utf8'))
      },
      afterAll: async () => {
        await pool?.end()
        await admin?.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`)
        await admin?.end()
      },
      fresh: async () => {
        await pool!.query('TRUNCATE users, settings, tasks, subjects, dismissed_external_uids CASCADE')
        await pool!.query(
          `INSERT INTO users (id, email, name) VALUES ($1, 'a@studyflow.local', 'A'), ($2, 'b@studyflow.local', 'B')`,
          [USER_A, USER_B],
        )
        return createPgRepositories(pool!)
      },
    },
  ]
}
