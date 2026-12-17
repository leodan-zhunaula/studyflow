// =============================================================================
// server.ts — Punto de entrada del servidor HTTP
// =============================================================================
// Inicializa la app y empieza a escuchar peticiones en el puerto configurado.
// -----------------------------------------------------------------------------

import { createApp } from './app.js'
import { ENV } from './config/env.js'
import { runMigrations } from './db/migrate.js'
import { createPool, isUuid } from './db/pool.js'
import { createInMemoryRepositories, createPgRepositories, type Repositories } from './repositories/index.js'
import { EncryptionError, parseEncryptionKey } from './services/crypto.service.js'
import { startCompletedPurgeJob } from './jobs/completedPurge.job.js'
import { purgeExpiredCompletedTasks } from './services/completedPurge.service.js'

if (!isUuid(ENV.DEFAULT_USER_ID)) {
  console.error('❌ DEFAULT_USER_ID debe ser un UUID válido en backend/.env')
  process.exit(1)
}

// ¿Dónde guardamos los datos? Si hay DATABASE_URL, en PostgreSQL; si no, en memoria.
let repositories: Repositories
let closeDatabase = async (): Promise<void> => {}

if (ENV.DATABASE_URL) {
  const pool = createPool(ENV.DATABASE_URL)
  // Comprobamos la conexión y aplicamos migraciones idempotentes AL ARRANCAR:
  // es mejor fallar ahora con un mensaje claro que en la primera petición.
  try {
    await pool.query('SELECT 1')
    const applied = await runMigrations(pool)
    if (applied.length > 0) {
      console.log(`📦 Migraciones aplicadas: ${applied.join(', ')}`)
    }
    const { rowCount } = await pool.query('SELECT 1 FROM users WHERE id = $1', [ENV.DEFAULT_USER_ID])
    if (!rowCount) {
      console.error(`❌ La cuenta por defecto (${ENV.DEFAULT_USER_ID}) no existe en la tabla users.`)
      console.error('   Aplica db/migrations/003_accounts_user_id.sql o db/seed.sql antes de iniciar.')
      process.exit(1)
    }
  } catch (error) {
    console.error('❌ No se pudo conectar a PostgreSQL. Revisa DATABASE_URL en backend/.env')
    console.error(`   Motivo: ${error instanceof Error ? error.message : String(error)}`)
    process.exit(1)
  }
  repositories = createPgRepositories(pool)
  closeDatabase = () => pool.end()
  console.log('🐘 Datos en PostgreSQL')
} else {
  repositories = createInMemoryRepositories()
  console.warn('⚠️  DATABASE_URL no está definida: los datos viven en MEMORIA y se pierden al reiniciar.')
}

// Sin una clave válida el servidor arranca igual (tareas y materias funcionan),
// pero «Guardar y probar» la URL de Moodle responde 503. Lo avisamos AL ARRANCAR
// para que el motivo esté en el log y no haya que adivinarlo. Auditoría A-08.
try {
  parseEncryptionKey(ENV.MOODLE_ENCRYPTION_KEY)
} catch (error) {
  const reason = error instanceof EncryptionError ? error.message : String(error)
  console.warn(`⚠️  ${reason} Conectar Moodle responderá 503 hasta que la definas (ver .env.example).`)
}

const app = createApp(repositories)

// CP-011: cada hora se borran las tareas completadas hace más de 24 h (y se apunta la lápida de las de Moodle).
// El caso de uso (purgeExpiredCompletedTasks) no sabe de temporizadores; el temporizador no sabe de tareas.
const purgeJob = startCompletedPurgeJob({
  run: async () => {
    const { purged } = await purgeExpiredCompletedTasks(
      { tasks: repositories.tasks, review: repositories.review, taskChanges: repositories.taskChanges },
      new Date(),
    )
    if (purged > 0) console.log(`🧹 Borradas ${purged} tareas completadas hace más de 24 h`)
  },
})

const server = app.listen(ENV.PORT, () => {
  console.log(`🚀 Servidor StudyFlow ejecutándose en http://localhost:${ENV.PORT}`)
  console.log(`📡 Endpoints disponibles en:`)
  console.log(`   - GET    /api/health`)
  console.log(`   - GET    /api/subjects`)
  console.log(`   - GET    /api/tasks`)
  console.log(`   - POST   /api/tasks`)
  console.log(`   - PUT    /api/tasks/:id`)
  console.log(`   - PATCH  /api/tasks/:id/toggle`)
  console.log(`   - DELETE /api/tasks/:id`)
  console.log(`   - GET    /api/stats`)
  console.log(`   - GET    /api/tasks/:id/changes`)
  console.log(`   - POST   /api/tasks/:id/revert`)
  console.log(`   - POST   /api/moodle/sync`)
})

// Si el servidor no puede arrancar, Node lanza un error largo y críptico
// ("Unhandled 'error' event ... EADDRINUSE"). El caso más común es que el
// puerto ya esté ocupado (otro `npm run dev` abierto en otra terminal), así que
// lo explicamos en lenguaje claro y salimos con código 1 (= terminó con error).
server.on('error', (error: NodeJS.ErrnoException) => {
  if (error.code === 'EADDRINUSE') {
    console.error(`❌ El puerto ${ENV.PORT} ya está en uso.`)
    console.error('   ¿Tienes otro backend abierto en otra terminal? Ciérralo (Ctrl+C) o')
    console.error('   cambia PORT en backend/.env (y el proxy en frontend/vite.config.ts).')
  } else {
    console.error('❌ No se pudo iniciar el servidor:', error)
  }
  process.exit(1)
})

// Apagado ordenado: dejamos de aceptar peticiones y cerramos las conexiones a
// la BD, en vez de cortarlas de golpe.
// - SIGINT: Ctrl+C en la terminal (`npm run dev`).
// - SIGTERM: lo que envía `docker compose stop/down/restart`. Node corre como
//   PID 1 en el contenedor y PID 1 IGNORA SIGTERM si nadie lo escucha: sin
//   esto, Docker esperaba 10 s y lo mataba con SIGKILL (código 137). Auditoría A-04.
function shutdown(): void {
  purgeJob.stop()
  server.close(() => {
    void closeDatabase().finally(() => process.exit(0))
  })
}
process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)
