// =============================================================================
// scripts/test-pg.cjs — Corre las pruebas CON PostgreSQL real (sin saltarse nada)
// =============================================================================
// Qué hace:
//   1. Lee las credenciales DB_HOST/DB_PORT/DB_USER/DB_PASSWORD del `.env` de la raíz
//      del repositorio (o de las variables de entorno). Nunca las imprime.
//   2. Crea (si no existe) la base DESECHABLE `studyflow_test_claude`. Solo se admiten
//      nombres `studyflow_test_*`: jamás toca `studyflow_dev` ni otras bases.
//   3. Ejecuta Vitest con TEST_DATABASE_URL apuntando a esa base. Cada archivo de
//      pruebas usa su propio esquema temporal, que se borra al terminar.
//
// Uso (desde backend/):  npm run test:pg [-- argumentos de vitest]
//                         node scripts/test-pg.cjs --drop   (borra la base de prueba al acabar)
// =============================================================================
const fs = require('node:fs')
const path = require('node:path')
const { spawnSync } = require('node:child_process')
const { Client } = require('pg')

function readEnvFile(file) {
  const out = {}
  if (!fs.existsSync(file)) return out
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*?)\s*$/)
    if (m) out[m[1]] = m[2].replace(/^(["'])(.*)\1$/, '$2')
  }
  return out
}

const root = path.resolve(__dirname, '..', '..')
const fileEnv = { ...readEnvFile(path.join(root, '.env')), ...readEnvFile(path.join(root, 'backend', '.env')) }
const get = (k) => process.env[k] ?? fileEnv[k]

const testDb = process.env.TEST_DB_NAME || 'studyflow_test_claude'
if (!/^studyflow_test_[a-z0-9_]+$/.test(testDb)) {
  console.error('Nombre de base de prueba no permitido (debe ser studyflow_test_*).')
  process.exit(2)
}
const conn = { host: get('DB_HOST') || 'localhost', port: Number(get('DB_PORT') || 5432), user: get('DB_USER'), password: get('DB_PASSWORD') }
if (!conn.user || !conn.password) {
  console.error('Faltan DB_USER / DB_PASSWORD (pon un .env en la raíz del repo; ver .env.example).')
  process.exit(2)
}

async function withAdmin(fn) {
  const c = new Client({ ...conn, database: 'postgres' })
  await c.connect()
  try { return await fn(c) } finally { await c.end() }
}

async function main() {
  const drop = process.argv.includes('--drop')
  const args = process.argv.slice(2).filter((a) => a !== '--drop')
  await withAdmin(async (c) => {
    const r = await c.query('select 1 from pg_database where datname=$1', [testDb])
    if (!r.rowCount) { await c.query(`create database "${testDb}"`); console.log(`Base de prueba creada: ${testDb}`) }
    else console.log(`Base de prueba existente: ${testDb}`)
  })
  const url = `postgres://${encodeURIComponent(conn.user)}:${encodeURIComponent(conn.password)}@${conn.host}:${conn.port}/${testDb}`
  const bin = path.join(__dirname, '..', 'node_modules', 'vitest', 'vitest.mjs')
  const res = spawnSync(process.execPath, [bin, 'run', '--pool=forks', ...args], {
    cwd: path.join(__dirname, '..'), stdio: 'inherit', env: { ...process.env, TEST_DATABASE_URL: url },
  })
  if (drop) {
    await withAdmin(async (c) => {
      await c.query('select pg_terminate_backend(pid) from pg_stat_activity where datname=$1 and pid<>pg_backend_pid()', [testDb])
      await c.query(`drop database if exists "${testDb}"`)
      console.log(`Base de prueba borrada: ${testDb}`)
    })
  }
  process.exit(res.status ?? 1)
}
main().catch((e) => { console.error('Error:', e.code || e.message); process.exit(1) })
