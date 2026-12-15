// =============================================================================
// e2e/support/start-backend.cjs — Prepara la base E2E y arranca el backend
// =============================================================================
// Playwright arranca los servidores ANTES que globalSetup, así que la base se crea aquí.
// El backend corre desde backend/ con tsx, contra la base `studyflow_test_e2e` y el
// Moodle falso. No usa tu Docker ni tu base de desarrollo.
// -----------------------------------------------------------------------------
const { spawn } = require('node:child_process')
const path = require('node:path')
const { createDatabase, databaseUrl } = require('./pg.cjs')

const BACKEND_PORT = process.env.E2E_BACKEND_PORT || '3211'

async function main() {
  await createDatabase()
  const backendDir = path.resolve(__dirname, '..', '..', 'backend')
  const child = spawn(process.execPath, [path.join(backendDir, 'node_modules', 'tsx', 'dist', 'cli.mjs'), 'src/server.ts'], {
    cwd: backendDir,
    stdio: 'inherit',
    env: {
      ...process.env,
      PORT: BACKEND_PORT,
      NODE_ENV: 'development',
      DATABASE_URL: databaseUrl(),
      DEFAULT_USER_ID: '00000000-0000-4000-8000-000000000001',
      FRONTEND_URL: `http://localhost:${process.env.E2E_FRONTEND_PORT || '5273'}`,
      MOODLE_ICAL_URL: `http://localhost:${process.env.FAKE_MOODLE_PORT || '3212'}/feed.ics`,
      // Clave solo para pruebas (no es ningún secreto real).
      MOODLE_ENCRYPTION_KEY: '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
    },
  })
  child.on('exit', (code) => process.exit(code ?? 0))
  for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => child.kill())
}
main().catch((e) => {
  console.error('[e2e] no se pudo preparar el backend:', e.code || e.message)
  process.exit(1)
})
