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
const path = require('node:path')
const { spawnSync } = require('node:child_process')
const { resolveTestDatabase, dropTestDatabase, testDbName } = require('./pg-test-db.cjs')

async function main() {
  const drop = process.argv.includes('--drop')
  const args = process.argv.slice(2).filter((a) => a !== '--drop')
  const { url, source } = await resolveTestDatabase()
  console.log(`PostgreSQL para las pruebas: ${source}`)
  const bin = path.join(__dirname, '..', 'node_modules', 'vitest', 'vitest.mjs')
  // TEST_DATABASE_URL ya va definida: el globalSetup de Vitest solo comprueba que responde.
  const res = spawnSync(process.execPath, [bin, 'run', ...args], {
    cwd: path.join(__dirname, '..'), stdio: 'inherit', env: { ...process.env, TEST_DATABASE_URL: url },
  })
  if (drop) {
    await dropTestDatabase()
    console.log(`Base de prueba borrada: ${testDbName()}`)
  }
  process.exit(res.status ?? 1)
}
main().catch((e) => { console.error('Error:', e.code || e.message); process.exit(1) })
