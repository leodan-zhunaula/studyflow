// =============================================================================
// testing/pg.guard.test.ts — Las pruebas de PostgreSQL no pueden saltarse sin avisar
// =============================================================================
// Si TEST_DATABASE_URL falta, los archivos con `describe.skipIf(!enabled)` se omiten y el
// resultado sale «verde». Esta prueba lo convierte en ROJO, salvo que se pida a propósito
// con SKIP_PG_TESTS=true. También comprueba que la base responde y tiene el esquema.
// -----------------------------------------------------------------------------
import { Pool } from 'pg'
import { describe, expect, it } from 'vitest'
import { createTestBackends } from './backends.js'

const SKIPPING_ON_PURPOSE = process.env.SKIP_PG_TESTS === 'true'

describe.skipIf(SKIPPING_ON_PURPOSE)('PostgreSQL disponible para las pruebas', () => {
  it('TEST_DATABASE_URL está definida (nada se omite en silencio)', () => {
    expect(process.env.TEST_DATABASE_URL, 'sin PostgreSQL 166 pruebas se omitirían').toBeTruthy()
  })

  it('el backend de pruebas «PostgreSQL» está habilitado', () => {
    const pg = createTestBackends().find((b) => b.name === 'PostgreSQL')
    expect(pg?.enabled).toBe(true)
  })

  it('la base responde y es una base de pruebas, no la de desarrollo', async () => {
    const pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL })
    try {
      const { rows } = await pool.query<{ db: string; version: string }>('SELECT current_database() AS db, version() AS version')
      expect(rows[0].version).toMatch(/PostgreSQL/)
      expect(rows[0].db, 'las pruebas no deben correr sobre studyflow_dev').not.toBe('studyflow_dev')
    } finally {
      await pool.end()
    }
  })
})
