// =============================================================================
// e2e/support/pg.cjs — Acceso a PostgreSQL para el E2E (base DESECHABLE)
// =============================================================================
// Solo se admiten bases llamadas `studyflow_test_*`. Las credenciales salen de
// E2E_DATABASE_ADMIN_URL o, si no existe, de DB_HOST/DB_PORT/DB_USER/DB_PASSWORD del
// `.env` de la raíz del repositorio. Nunca se imprimen.
// -----------------------------------------------------------------------------
const fs = require('node:fs')
const path = require('node:path')
const { Client } = require('pg')

const ROOT = path.resolve(__dirname, '..', '..')
const E2E_DB = process.env.E2E_DB_NAME || 'studyflow_test_e2e'
if (!/^studyflow_test_[a-z0-9_]+$/.test(E2E_DB)) throw new Error('E2E_DB_NAME debe ser studyflow_test_*')

function readEnv(file) {
  const out = {}
  if (!fs.existsSync(file)) return out
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*?)\s*$/)
    if (m) out[m[1]] = m[2].replace(/^(["'])(.*)\1$/, '$2')
  }
  return out
}

function connection() {
  const env = { ...readEnv(path.join(ROOT, '.env')), ...process.env }
  if (!env.DB_USER || !env.DB_PASSWORD) throw new Error('Faltan DB_USER / DB_PASSWORD (.env de la raíz del repositorio).')
  return { host: env.DB_HOST || 'localhost', port: Number(env.DB_PORT || 5432), user: env.DB_USER, password: env.DB_PASSWORD }
}

const databaseUrl = () => {
  const c = connection()
  return `postgres://${encodeURIComponent(c.user)}:${encodeURIComponent(c.password)}@${c.host}:${c.port}/${E2E_DB}`
}

async function withClient(database, fn) {
  const client = new Client({ ...connection(), database })
  await client.connect()
  try {
    return await fn(client)
  } finally {
    await client.end()
  }
}

const sql = (file) => fs.readFileSync(path.join(ROOT, 'backend', 'db', file), 'utf8')

// Crea la base desde cero (schema.sql + seed.sql, igual que Docker Compose).
async function createDatabase() {
  await withClient('postgres', async (c) => {
    await c.query(`DROP DATABASE IF EXISTS "${E2E_DB}" WITH (FORCE)`)
    await c.query(`CREATE DATABASE "${E2E_DB}"`)
  })
  await withClient(E2E_DB, async (c) => {
    await c.query(sql('schema.sql'))
    await c.query(sql('seed.sql'))
  })
}

// Vacía TODO y vuelve a sembrar: cada prueba empieza con los mismos datos de ejemplo.
async function resetData() {
  await withClient(E2E_DB, async (c) => {
    await c.query('TRUNCATE users CASCADE')
    await c.query(sql('seed.sql'))
  })
}

async function dropDatabase() {
  await withClient('postgres', (c) => c.query(`DROP DATABASE IF EXISTS "${E2E_DB}" WITH (FORCE)`))
}

async function query(text, params) {
  return withClient(E2E_DB, (c) => c.query(text, params))
}

module.exports = { E2E_DB, databaseUrl, createDatabase, resetData, dropDatabase, query }
