// =============================================================================
// db/migrate.ts — Ejecutor idempotente de migraciones al arranque
// =============================================================================
// Lee `backend/db/migrations/*.sql` en orden numérico y aplica las que aún no
// figuren en `schema_migrations`. Como todas las migraciones son idempotentes
// (`IF NOT EXISTS`), también funciona sin errores sobre bases inicializadas
// con `schema.sql`.
// -----------------------------------------------------------------------------

import { readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import type { Pool } from 'pg'

const DEFAULT_MIGRATIONS_DIR = fileURLToPath(new URL('../../db/migrations', import.meta.url))

export async function runMigrations(
  pool: Pool,
  migrationsDir: string = DEFAULT_MIGRATIONS_DIR,
): Promise<string[]> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      filename   TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `)

  const { rows } = await pool.query<{ filename: string }>('SELECT filename FROM schema_migrations')
  const applied = new Set(rows.map((r) => r.filename))

  const files = readdirSync(migrationsDir)
    .filter((file) => file.endsWith('.sql'))
    .sort()

  const newlyApplied: string[] = []
  for (const file of files) {
    if (applied.has(file)) continue
    const sql = readFileSync(join(migrationsDir, file), 'utf8')
    await pool.query(sql)
    await pool.query('INSERT INTO schema_migrations (filename) VALUES ($1) ON CONFLICT (filename) DO NOTHING', [file])
    newlyApplied.push(file)
  }

  return newlyApplied
}
