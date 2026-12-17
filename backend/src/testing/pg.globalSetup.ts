// =============================================================================
// testing/pg.globalSetup.ts — Garantiza que las pruebas de PostgreSQL SE EJECUTAN
// =============================================================================
// Antes, si no definías TEST_DATABASE_URL, 166 pruebas se «omitían» en silencio y el resultado
// parecía verde sin haber probado PostgreSQL. Ahora, antes de empezar:
//   1. Se localiza (o se crea) una base de pruebas: TEST_DATABASE_URL o el `.env` (ver scripts/pg-test-db.cjs).
//   2. Si no hay PostgreSQL disponible, la ejecución FALLA con un mensaje claro.
//   3. La única forma de saltarlas es pedirlo a propósito: SKIP_PG_TESTS=true npm test.
// (No importa 'vitest': un globalSetup corre fuera del contexto de las pruebas.)
// -----------------------------------------------------------------------------
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)

export default async function setup(): Promise<void> {
  if (process.env.SKIP_PG_TESTS === 'true') {
    delete process.env.TEST_DATABASE_URL
    console.warn('\n⚠ SKIP_PG_TESTS=true: las pruebas de PostgreSQL se OMITEN a propósito. Esto NO verifica PostgreSQL.\n')
    return
  }
  const { resolveTestDatabase } = require('../../scripts/pg-test-db.cjs') as { resolveTestDatabase: () => Promise<{ url: string; source: string }> }
  try {
    const { url, source } = await resolveTestDatabase()
    process.env.TEST_DATABASE_URL = url
    console.log(`\nPostgreSQL para las pruebas: ${source}\n`)
  } catch (error) {
    const message =
      `\n${(error as Error).message}\n\n` +
      'Las pruebas de PostgreSQL no pueden omitirse en silencio. Opciones:\n' +
      '  1. Enciende PostgreSQL y pon DB_USER / DB_PASSWORD en el .env de la raíz (ver .env.example).\n' +
      '  2. O define TEST_DATABASE_URL (p. ej. la base de docker-compose.qa.yml).\n' +
      '  3. Solo si de verdad no puedes: SKIP_PG_TESTS=true npm test (queda anotado como NO verificado).\n'
    // Se imprime aquí y la traza se descarta: Vitest falla al formatear la traza de un globalSetup y taparía el mensaje.
    console.error(message)
    const failure = new Error('PostgreSQL no disponible para las pruebas (ver el mensaje de arriba).')
    failure.stack = failure.message
    throw failure
  }
}
