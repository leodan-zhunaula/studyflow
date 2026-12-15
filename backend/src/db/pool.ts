// =============================================================================
// db/pool.ts — Conexión a PostgreSQL
// =============================================================================
// ¿QUÉ ES UN POOL? Abrir una conexión a la base de datos es lento. Un `Pool`
// mantiene unas cuantas conexiones abiertas y las presta a cada consulta
// (`pool.query(...)`), así que se crea UNA vez al arrancar y se comparte.
// -----------------------------------------------------------------------------

import { Pool } from 'pg'

export function createPool(connectionString: string): Pool {
  const pool = new Pool({ connectionString })

  // Si una conexión ociosa se cae (p. ej. reinicias PostgreSQL), `pg` emite
  // 'error'. Sin este manejador Node lo trataría como excepción no capturada
  // y cerraría todo el proceso.
  pool.on('error', (error) => {
    console.error('[PostgreSQL] error en una conexión ociosa:', error.message)
  })

  return pool
}

// Los ids son UUID. Si le pasas a PostgreSQL un texto que no lo es
// (GET /api/tasks/hola), lanza "invalid input syntax for type uuid" y
// acabaría en un 500. Los repositorios comprueban esto antes y responden
// "no existe" (null / false), igual que el repositorio en memoria.
const UUID_FORMAT = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function isUuid(value: string): boolean {
  return UUID_FORMAT.test(value)
}

// Códigos de error de PostgreSQL que traducimos a errores de la API.
// Lista completa: https://www.postgresql.org/docs/current/errcodes-appendix.html
export const PG_UNIQUE_VIOLATION = '23505'
export const PG_FOREIGN_KEY_VIOLATION = '23503'
// ON DELETE RESTRICT: PostgreSQL 18 lo informa como 23001 (antes 23503). Se aceptan ambos.
export const PG_RESTRICT_VIOLATION = '23001'

export function pgErrorCode(error: unknown): string | undefined {
  return typeof error === 'object' && error !== null && 'code' in error ? String(error.code) : undefined
}
