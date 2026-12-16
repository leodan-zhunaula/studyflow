// =============================================================================
// scripts/pg-test-db.cjs — Localiza (o crea) la base DESECHABLE para las pruebas
// =============================================================================
// Lo usan `npm test` (vía src/testing/pg.globalSetup.ts) y `npm run test:pg`.
// Orden de búsqueda:
//   1. TEST_DATABASE_URL (si ya la defines: Docker, CI, etc.). Solo se comprueba que responde.
//   2. DB_HOST / DB_PORT / DB_USER / DB_PASSWORD del `.env` de la raíz del repositorio (o de backend/.env,
//      o de las variables de entorno). Se crea la base `studyflow_test_claude` si no existe.
// Seguridad: solo se crean bases `studyflow_test_*`; nunca se toca `studyflow_dev` ni otras.
// Las credenciales no se imprimen.
// -----------------------------------------------------------------------------
const fs = require('node:fs')
const path = require('node:path')
const { Client } = require('pg')

const ROOT = path.resolve(__dirname, '..', '..')
const DEFAULT_TEST_DB = 'studyflow_test_claude'

function readEnvFile(file) {
  const out = {}
  if (!fs.existsSync(file)) return out
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*?)\s*$/)
    if (m) out[m[1]] = m[2].replace(/^(["'])(.*)\1$/, '$2')
  }
  return out
}

function testDbName() {
  const name = process.env.TEST_DB_NAME || DEFAULT_TEST_DB
  if (!/^studyflow_test_[a-z0-9_]+$/.test(name)) throw new Error('TEST_DB_NAME debe ser studyflow_test_* (nunca la base de desarrollo).')
  return name
}

function credentials() {
  const env = { ...readEnvFile(path.join(ROOT, '.env')), ...readEnvFile(path.join(ROOT, 'backend', '.env')), ...process.env }
  if (!env.DB_USER || !env.DB_PASSWORD) return null
  return { host: env.DB_HOST || 'localhost', port: Number(env.DB_PORT || 5432), user: env.DB_USER, password: env.DB_PASSWORD }
}

async function withClient(config, fn) {
  const client = new Client(config)
  await client.connect()
  try {
    return await fn(client)
  } finally {
    await client.end()
  }
}

// Devuelve { url, source } o lanza un Error con una explicación en español.
async function resolveTestDatabase() {
  const explicit = process.env.TEST_DATABASE_URL
  if (explicit) {
    try {
      await withClient({ connectionString: explicit, connectionTimeoutMillis: 5000 }, (c) => c.query('SELECT 1'))
    } catch (e) {
      throw new Error(`TEST_DATABASE_URL está definida pero no responde (${e.code || e.message}).`)
    }
    return { url: explicit, source: 'TEST_DATABASE_URL' }
  }

  const creds = credentials()
  if (!creds) {
    throw new Error('No hay credenciales de PostgreSQL: define DB_USER y DB_PASSWORD en el .env de la raíz (ver .env.example) o TEST_DATABASE_URL.')
  }
  const name = testDbName()
  try {
    await withClient({ ...creds, database: 'postgres', connectionTimeoutMillis: 5000 }, async (c) => {
      const r = await c.query('SELECT 1 FROM pg_database WHERE datname = $1', [name])
      if (!r.rowCount) await c.query(`CREATE DATABASE "${name}"`)
    })
  } catch (e) {
    throw new Error(`No se pudo usar PostgreSQL en ${creds.host}:${creds.port} (${e.code || e.message}). ¿Está encendido y puede el usuario crear bases?`)
  }
  const url = `postgres://${encodeURIComponent(creds.user)}:${encodeURIComponent(creds.password)}@${creds.host}:${creds.port}/${name}`
  return { url, source: `.env (${creds.host}:${creds.port}/${name})` }
}

async function dropTestDatabase() {
  const creds = credentials()
  if (!creds) return
  const name = testDbName()
  await withClient({ ...creds, database: 'postgres' }, (c) => c.query(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`))
}

module.exports = { resolveTestDatabase, dropTestDatabase, testDbName }
