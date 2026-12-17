// =============================================================================
// security-persistence.cjs — Prueba REAL de persistencia y CORS (servidor vivo)
// =============================================================================
// A diferencia de las pruebas de Vitest (que usan la app en el mismo proceso),
// aquí se levanta el servidor de verdad (`tsx src/server.ts`) contra PostgreSQL y
// se le habla por la red. Comprueba:
//   P1  Los datos sobreviven a MATAR el servidor de golpe y reiniciarlo.
//   P2  Los datos sobreviven a reiniciar la BASE DE DATOS (docker restart).
//   P3  Sincronizar de nuevo es idempotente tras reiniciar (no duplica, respeta lápidas).
//   P4  La URL de Moodle está CIFRADA en la BD y no sale en ninguna respuesta ni log.
//   P5  Todas las filas pertenecen a una cuenta (user_id) y las migraciones son idempotentes.
//   C1  CORS real: el origen del frontend sí; uno ajeno, `null` o parecido, no.
//   C2  Preflight, cabeceras de seguridad y errores sin detalles internos.
//   M1  CP-006: una tarea ARCHIVADA (modelo v0.2) pasa a Revisión al arrancar (migración 007).
//   M2  CP-007: la hora de Moodle se importa en la zona del estudiante.
//   M3  Tres sincronizaciones simultáneas: nunca un 500 ni tareas duplicadas.
//
// Cómo ejecutarla (desde la raíz del repositorio):
//   node docs/tecnica/auditoria/security-persistence.cjs          (con Docker encendido)
//   node docs/tecnica/auditoria/security-persistence.cjs --local  (PostgreSQL instalado)
// Modo Docker: crea un contenedor PostgreSQL PROPIO (`studyflow-claude-persist-db`, puerto
// 55434) y lo ELIMINA al terminar. No toca la base de datos de desarrollo.
// Modo --local: usa DB_HOST/DB_PORT/DB_USER/DB_PASSWORD del `.env` de la raíz (nunca se
// imprimen), crea la base DESECHABLE `studyflow_test_persist` y la borra al terminar. «Reiniciar
// la BD» se simula cortando todas las conexiones (pg_terminate_backend): reiniciar el servicio
// de Windows exige permisos de administrador. Nunca toca otras bases.
// -----------------------------------------------------------------------------

const { spawn, execFileSync } = require('node:child_process')
const path = require('node:path')
const LOCAL = process.argv.includes('--local')

const ROOT = path.resolve(__dirname, '..', '..', '..')
const BACKEND = path.join(ROOT, 'backend')
const DB_CONTAINER = 'studyflow-claude-persist-db'
const DB_PORT = 55434
const API_PORT = 3111
const BASE = `http://localhost:${API_PORT}`
const FRONTEND = 'http://localhost:8080'
const LOCAL_DB = 'studyflow_test_persist'
const LOCAL_CONN = (() => {
  if (!LOCAL) return null
  const env = {}
  for (const l of require('node:fs').readFileSync(path.join(ROOT, '.env'), 'utf8').split(/\r?\n/)) {
    const m = l.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*?)\s*$/)
    if (m) env[m[1]] = m[2].replace(/^(["'])(.*)\1$/, '$2')
  }
  return { host: env.DB_HOST || 'localhost', port: env.DB_PORT || '5432', user: env.DB_USER, password: env.DB_PASSWORD }
})()
const DB_URL = LOCAL
  ? `postgres://${encodeURIComponent(LOCAL_CONN.user)}:${encodeURIComponent(LOCAL_CONN.password)}@${LOCAL_CONN.host}:${LOCAL_CONN.port}/${LOCAL_DB}`
  : `postgres://test:test@localhost:${DB_PORT}/test`
const PSQL_BIN = process.env.PSQL_BIN || 'C:/Program Files/PostgreSQL/18/bin/psql.exe'
// psql contra la base local (la clave va por entorno, no por la línea de comandos).
const localPsql = (db, args, input) =>
  execFileSync(PSQL_BIN, ['-h', LOCAL_CONN.host, '-p', String(LOCAL_CONN.port), '-U', LOCAL_CONN.user, '-d', db, ...args], {
    encoding: 'utf8', input, env: { ...process.env, PGPASSWORD: LOCAL_CONN.password }, stdio: ['pipe', 'pipe', 'pipe'],
  })
const KEY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef'

let passed = 0
let failed = 0
const check = (name, ok, detail = '') => {
  if (ok) passed++
  else failed++
  console.log(`${ok ? '  ✔' : '  ✘'} ${name}${ok ? '' : detail ? `  → ${detail}` : ''}`)
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const docker = (...args) => execFileSync('docker', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
const psql = (sql) => (LOCAL ? localPsql(LOCAL_DB, ['-tAc', sql]) : docker('exec', DB_CONTAINER, 'psql', '-U', 'test', '-d', 'test', '-tAc', sql)).trim()

async function waitFor(fn, label, tries = 60, every = 500) {
  for (let i = 0; i < tries; i++) {
    try {
      if (await fn()) return true
    } catch {
      /* se reintenta */
    }
    await sleep(every)
  }
  throw new Error(`Tiempo agotado esperando: ${label}`)
}

// ---- servidor ---------------------------------------------------------------
let server
let serverLog = ''
function startServer() {
  serverLog = serverLog // se conserva entre reinicios para revisar TODO lo que escribió
  server = spawn('npx', ['tsx', 'src/server.ts'], {
    cwd: BACKEND,
    shell: true,
    env: {
      ...process.env,
      DATABASE_URL: DB_URL,
      PORT: String(API_PORT),
      FRONTEND_URL: FRONTEND,
      NODE_ENV: 'development',
      MOODLE_ENCRYPTION_KEY: KEY,
      MOODLE_ICAL_URL: '',
    },
  })
  server.stdout.on('data', (d) => (serverLog += d))
  server.stderr.on('data', (d) => (serverLog += d))
}
function killServer() {
  // En Windows `tsx` lanza procesos hijos: hay que matar el ÁRBOL completo.
  try {
    execFileSync('taskkill', ['/PID', String(server.pid), '/T', '/F'], { stdio: 'ignore' })
  } catch {
    /* ya terminó */
  }
}
const up = () => fetch(`${BASE}/api/health`).then((r) => r.ok)
const down = () => fetch(`${BASE}/api/health`).then(() => false, () => true)

// ---- cliente ----------------------------------------------------------------
async function api(method, url, body, headers = {}) {
  const res = await fetch(BASE + url, {
    method,
    headers: { ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...headers },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })
  const text = await res.text()
  let json = null
  try {
    json = JSON.parse(text)
  } catch {
    /* no era JSON */
  }
  return { status: res.status, headers: res.headers, text, json }
}

// Estado completo visible por la API (lo que debe sobrevivir).
async function snapshot() {
  const get = async (u) => (await api('GET', u)).json
  return {
    subjects: await get('/api/subjects'),
    tasks: await get('/api/tasks'),
    settings: await get('/api/settings'),
    review: await get('/api/review'),
    courses: await get('/api/moodle/courses'),
    status: await get('/api/moodle/status'),
    stats: await get('/api/stats'),
  }
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)

async function main() {
  console.log(LOCAL ? 'Usando PostgreSQL local (base desechable)...' : 'Levantando PostgreSQL propio...')
  if (LOCAL) {
    localPsql('postgres', ['-qc', `DROP DATABASE IF EXISTS "${LOCAL_DB}" WITH (FORCE)`])
    localPsql('postgres', ['-qc', `CREATE DATABASE "${LOCAL_DB}"`])
  } else {
  try {
    docker('rm', '-fv', DB_CONTAINER)
  } catch {
    /* no existía */
  }
  docker('run', '-d', '--name', DB_CONTAINER, '-e', 'POSTGRES_PASSWORD=test', '-e', 'POSTGRES_USER=test', '-e', 'POSTGRES_DB=test', '-p', `${DB_PORT}:5432`, 'postgres:16-alpine')
  await waitFor(() => psql('SELECT 1') === '1', 'PostgreSQL')
  // Igual que Docker Compose: schema.sql y seed.sql al crear la BD; luego el backend migra.
  }
  for (const file of ['schema.sql', 'seed.sql']) {
    if (LOCAL) {
      localPsql(LOCAL_DB, ['-v', 'ON_ERROR_STOP=1', '-q'], require('node:fs').readFileSync(path.join(BACKEND, 'db', file)))
      continue
    }
    execFileSync('docker', ['exec', '-i', DB_CONTAINER, 'psql', '-U', 'test', '-d', 'test', '-v', 'ON_ERROR_STOP=1', '-q'], {
      input: require('node:fs').readFileSync(path.join(BACKEND, 'db', file)),
      stdio: ['pipe', 'ignore', 'inherit'],
    })
  }

  // CP-006: una tarea que quedó ARCHIVADA con el modelo v0.2 (antes del hito 4). La migración
  // 007 la convertirá en un aviso «ya no está» cuando el backend arranque.
  psql("INSERT INTO tasks (id, user_id, title, source, external_uid, linked_to_moodle, archived_at) VALUES ('bbbbbbb1-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000001', 'Archivada antigua', 'moodle', 'uid-archivada-v02', true, '2026-10-20T10:00:00Z')")
  check('preparada una tarea archivada del modelo v0.2', psql('SELECT count(*) FROM tasks WHERE archived_at IS NOT NULL') === '1')

  console.log('Levantando el backend...')
  startServer()
  await waitFor(up, 'backend')

  // ======================= M1: CP-006 ==========================================
  console.log('\n[M1] CP-006 · el archivo v0.2 pasa a Revisión al arrancar')
  check('M1 · ya no hay tareas archivadas en la BD', psql('SELECT count(*) FROM tasks WHERE archived_at IS NOT NULL') === '0')
  const archivedRes = await api('GET', '/api/tasks/archived')
  check('M1 · GET /tasks/archived ya no existe (404, CP-006 paso B)', archivedRes.status === 404 && archivedRes.headers.get('deprecation') === null)
  const legacyItem = (await api('GET', '/api/review?type=missing')).json.find((i) => i.taskId === 'bbbbbbb1-0000-4000-8000-000000000001')
  check('M1 · aparece en «Ya no está en Moodle» con la fecha en que se archivó', Boolean(legacyItem) && legacyItem.createdAt === '2026-10-20T10:00:00.000Z', JSON.stringify(legacyItem))
  check('M1 · no sale en la lista de tareas pero sigue existiendo', !(await api('GET', '/api/tasks')).json.some((t) => t.id === 'bbbbbbb1-0000-4000-8000-000000000001') && (await api('GET', '/api/tasks/bbbbbbb1-0000-4000-8000-000000000001')).status === 200)

  // ======================= Preparar datos ======================================
  console.log('\n[Datos] Creando datos de prueba')
  const subject = (await api('POST', '/api/subjects', { name: 'Persistente' })).json
  const manual = (await api('POST', '/api/tasks', { title: 'Tarea manual', subjectId: subject.id, dueDate: '2026-12-01', dueTime: '08:30', priority: 'high' })).json
  const toggled = (await api('PATCH', `/api/tasks/${manual.id}/toggle`)).json
  check('crear materia y tarea, y completarla', Boolean(subject.id) && toggled.completed === true)
  // CP-010: recordatorios (con zona) para comprobar que sobreviven a matar el servidor y a reiniciar la BD.
  const withReminder = (await api('POST', '/api/tasks', { title: 'Con recordatorio', dueDate: '2099-01-10', reminders: [60, 1440], reminderAt: '2099-01-09T20:00:00-05:00' })).json
  check('CP-010 · el recordatorio con zona se guarda en UTC y las antelaciones también', withReminder.reminderAt === '2099-01-10T01:00:00.000Z' && same(withReminder.reminders, [60, 1440]), JSON.stringify(withReminder))
  check('guardar un ajuste', (await api('PUT', '/api/settings', { timezone: 'America/Bogota', autoPriority: true })).status === 200)

  const sampleUrl = `${BASE}/api/dev/moodle-sample.ics`
  const conn = await api('PUT', '/api/moodle/connection', { url: sampleUrl })
  check('conectar Moodle (calendario de ejemplo)', conn.status === 200, conn.text)
  const sync1 = await api('POST', '/api/moodle/sync')
  check('sincronizar crea tareas', sync1.status === 200 && sync1.json.created > 0, sync1.text)

  const imported = (await api('GET', '/api/tasks')).json.filter((t) => t.source === 'moodle')
  // M2 · CP-007: el calendario de ejemplo trae 23:59 UTC del 5 nov, 17:00 UTC del 8 nov y un día completo el 12.
  console.log('\n[M2] CP-007 · la hora de Moodle en la zona del estudiante (America/Guayaquil por defecto)')
  const at = (date) => imported.find((t) => t.dueDate === date)
  check('M2 · 23:59 UTC del 5 nov → 18:59 del 5 nov', at('2026-11-05')?.dueTime === '18:59', JSON.stringify(at('2026-11-05')))
  check('M2 · 17:00 UTC del 8 nov → 12:00 del 8 nov', at('2026-11-08')?.dueTime === '12:00', JSON.stringify(at('2026-11-08')))
  check('M2 · un evento de día completo vence al final del día (sin hora)', at('2026-11-12')?.dueTime === null)
  const toDelete = imported[0]
  await api('DELETE', `/api/tasks/${toDelete.id}`)
  const review = (await api('GET', '/api/review')).json
  const subjectItem = review.find((i) => i.type === 'subject')
  if (subjectItem) await api('POST', `/api/review/${subjectItem.id}/resolve`, { action: 'rename', name: 'Materia renombrada' })
  const rule = await api('PUT', '/api/moodle/courses/CURSO-PERSISTENTE', { subjectId: subject.id, policy: 'assign' })
  check('regla de curso guardada', rule.status === 200)

  const before = await snapshot()
  check('hay datos en todas las secciones', before.subjects.length > 3 && before.tasks.length > 3 && before.courses.length === 1)

  // ======================= P1: matar el servidor ===============================
  console.log('\n[P1] Matar el servidor de golpe (sin apagado ordenado) y reiniciarlo')
  killServer()
  await waitFor(down, 'que el servidor se detenga')
  check('el servidor está caído', true)
  startServer()
  await waitFor(up, 'backend reiniciado')
  const afterKill = await snapshot()
  for (const key of Object.keys(before)) check(`P1 · ${key} idénticos tras reiniciar el servidor`, same(before[key], afterKill[key]))

  // ======================= P3: idempotencia ====================================
  console.log('\n[P3] Sincronizar otra vez tras reiniciar')
  const sync2 = await api('POST', '/api/moodle/sync')
  check('P3 · no crea tareas ni avisos nuevos', sync2.status === 200 && sync2.json.created === 0 && Object.values(sync2.json.review).every((n) => n === 0), sync2.text)
  check('P3 · la tarea que borré (lápida) no vuelve', !(await api('GET', '/api/tasks')).json.some((t) => t.externalUid === toDelete.externalUid) && sync2.json.dismissed >= 1)
  const afterSync = await snapshot()
  check('P3 · tareas idénticas tras la segunda sincronización', same(before.tasks.map((t) => t.id).sort(), afterSync.tasks.map((t) => t.id).sort()))

  // ======================= P2: reiniciar la BD =================================
  console.log('\n[P2] Reiniciar la base de datos (docker restart)')
  if (LOCAL) localPsql('postgres', ['-qc', `SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '${LOCAL_DB}'`])
  else docker('restart', DB_CONTAINER)
  await waitFor(() => psql('SELECT 1') === '1', 'PostgreSQL tras reiniciar')
  // El pool del backend perdió sus conexiones: la primera petición puede fallar; debe recuperarse sola.
  let recovered = false
  for (let i = 0; i < 20 && !recovered; i++) {
    const r = await api('GET', '/api/tasks')
    recovered = r.status === 200
    if (!recovered) await sleep(500)
  }
  check('P2 · el backend se reconecta solo a la BD reiniciada', recovered)
  const afterDb = await snapshot()
  for (const key of ['subjects', 'tasks', 'settings', 'review', 'courses']) check(`P2 · ${key} idénticos tras reiniciar la BD`, same(afterSync[key], afterDb[key]))

  // ======================= P4: secretos ========================================
  console.log('\n[P4] Secretos y cifrado')
  const stored = psql('SELECT encrypted_url FROM moodle_connections LIMIT 1')
  check('P4 · la URL está cifrada en la BD (no aparece «http» ni el dominio)', stored.length > 20 && !/http|localhost|moodle/i.test(stored), stored.slice(0, 40))
  const statusText = (await api('GET', '/api/moodle/status')).text
  check('P4 · el estado solo trae el dominio, no la URL', !statusText.includes('moodle-sample.ics') && !statusText.includes('/api/dev'))
  check('P4 · GET /api/moodle/connection no existe (la URL es de solo escritura)', (await api('GET', '/api/moodle/connection')).status === 404)
  check('P4 · el registro del servidor no contiene la URL de Moodle ni la clave', !serverLog.includes('moodle-sample.ics') && !serverLog.includes(KEY))

  // ======================= P5: integridad ======================================
  console.log('\n[P5] Integridad de la BD')
  const orphans = ['tasks', 'subjects', 'settings', 'review_items', 'moodle_courses', 'moodle_connections', 'dismissed_external_uids']
    .map((t) => `${t}:${psql(`SELECT count(*) FROM ${t} WHERE user_id IS NULL`)}`)
  check('P5 · ninguna fila sin cuenta (user_id)', orphans.every((o) => o.endsWith(':0')), orphans.join(' '))
  const migrationFiles = require('node:fs').readdirSync(path.join(BACKEND, 'db', 'migrations')).filter((f) => f.endsWith('.sql')).length
  check(`P5 · las ${migrationFiles} migraciones están registradas`, psql('SELECT count(*) FROM schema_migrations') === String(migrationFiles))
  check('P5 · ninguna tarea manual vinculada a Moodle', psql("SELECT count(*) FROM tasks WHERE source='manual' AND linked_to_moodle") === '0')
  check('P5 · ningún UID de Moodle repetido', psql('SELECT count(*) FROM (SELECT external_uid FROM tasks WHERE external_uid IS NOT NULL GROUP BY user_id, external_uid HAVING count(*) > 1) x') === '0')

  // ======================= C1/C2: CORS =========================================
  console.log('\n[M3] Sincronizaciones simultáneas')
  const racing = await Promise.all([1, 2, 3, 4].map(() => api('POST', '/api/moodle/sync')))
  check('M3 · solo 200 o 409, nunca un 500', racing.every((r) => r.status === 200 || r.status === 409), racing.map((r) => r.status).join(','))
  check('M3 · al menos una termina bien', racing.some((r) => r.status === 200))
  const uidsAfter = (await api('GET', '/api/tasks')).json.filter((t) => t.externalUid).map((t) => t.externalUid)
  check('M3 · ningún UID duplicado', new Set(uidsAfter).size === uidsAfter.length)

  console.log('\n[M4] CP-010 / CP-011 · recordatorios, completadas a las 24 h y estadísticas')
  const stats0 = (await api('GET', '/api/stats')).json
  check('M4 · /stats trae completedTotal y open', Number.isInteger(stats0.completedTotal) && Number.isInteger(stats0.open) && stats0.completedTotal >= 1, JSON.stringify(stats0))
  check('M4 · descripción de 3001 caracteres → 400', (await api('POST', '/api/tasks', { title: 'x', description: 'd'.repeat(3001) })).status === 400)
  const lateReminder = await api('POST', '/api/tasks', { title: 'x', dueDate: '2099-01-10', reminderAt: '2099-01-12T00:00:00Z' })
  check('M4 · reminderAt posterior a la fecha límite → 400 con field reminderAt', lateReminder.status === 400 && lateReminder.json.field === 'reminderAt')
  const noZone = await api('POST', '/api/tasks', { title: 'x', dueDate: '2099-01-10', reminderAt: '2099-01-09T20:00:00' })
  check('M4 · reminderAt sin zona horaria → 400 (ambiguo)', noZone.status === 400 && noZone.json.field === 'reminderAt')
  const importedM4 = (await api('GET', '/api/tasks')).json.find((t) => t.source === 'moodle' && !t.completed)
  await api('PATCH', `/api/tasks/${importedM4.id}/toggle`)
  // Como si hubieran pasado 25 h desde que se completaron la manual y la de Moodle.
  psql(`UPDATE tasks SET completed_at = now() - interval '25 hours' WHERE id IN ('${manual.id}', '${importedM4.id}')`)
  const totalBeforePurge = (await api('GET', '/api/stats')).json.completedTotal
  killServer()
  await waitFor(down, 'que el servidor se detenga')
  startServer() // al arrancar, el trabajo programado se ejecuta y borra las vencidas
  await waitFor(up, 'backend reiniciado')
  await waitFor(async () => (await api('GET', `/api/tasks/${manual.id}`)).status === 404, 'la purga de la manual', 30, 500)
  check('M4 · la manual completada hace 25 h se borró sola', (await api('GET', `/api/tasks/${manual.id}`)).status === 404)
  check('M4 · la de Moodle también', (await api('GET', `/api/tasks/${importedM4.id}`)).status === 404)
  check('M4 · de la de Moodle queda su lápida', psql(`SELECT count(*) FROM dismissed_external_uids WHERE external_uid = '${importedM4.externalUid}'`) === '1')
  check('M4 · completedTotal NO bajó al purgar', (await api('GET', '/api/stats')).json.completedTotal === totalBeforePurge)
  const resync = await api('POST', '/api/moodle/sync')
  if (resync.status === 200) check('M4 · la sincronización no recrea la tarea de Moodle borrada', !(await api('GET', '/api/tasks')).json.some((t) => t.externalUid === importedM4.externalUid))
  check('M4 · la tarea con recordatorio sigue intacta', (await api('GET', `/api/tasks/${withReminder.id}`)).json.reminderAt === '2099-01-10T01:00:00.000Z')

  console.log('\n[C1] CORS contra el servidor real')
  const withOrigin = (origin) => api('GET', '/api/tasks', undefined, { Origin: origin })
  const ok = await withOrigin(FRONTEND)
  check('C1 · el origen del frontend recibe su propio origen', ok.headers.get('access-control-allow-origin') === FRONTEND)
  for (const origin of ['https://evil.example', 'null', 'http://localhost:8080.evil.example', 'http://localhost:5173', 'https://localhost:8080']) {
    const res = await withOrigin(origin)
    const allow = res.headers.get('access-control-allow-origin')
    check(`C1 · origen ajeno «${origin}» no se autoriza`, allow !== origin && allow !== '*', `devolvió ${allow}`)
  }
  check('C1 · sin credenciales entre orígenes', ok.headers.get('access-control-allow-credentials') === null)

  console.log('\n[C2] Preflight, cabeceras y errores')
  const pre = await fetch(`${BASE}/api/tasks`, {
    method: 'OPTIONS',
    headers: { Origin: FRONTEND, 'Access-Control-Request-Method': 'DELETE', 'Access-Control-Request-Headers': 'content-type' },
  })
  check('C2 · preflight del frontend → 204 con DELETE permitido', pre.status === 204 && /DELETE/.test(pre.headers.get('access-control-allow-methods') ?? ''))
  const preEvil = await fetch(`${BASE}/api/tasks`, { method: 'OPTIONS', headers: { Origin: 'https://evil.example', 'Access-Control-Request-Method': 'DELETE' } })
  check('C2 · preflight de un origen ajeno no autoriza a ese origen', preEvil.headers.get('access-control-allow-origin') !== 'https://evil.example')
  check('C2 · sin X-Powered-By', ok.headers.get('x-powered-by') === null)
  check('C2 · X-Content-Type-Options: nosniff', ok.headers.get('x-content-type-options') === 'nosniff')
  const big = await api('POST', '/api/tasks', { title: 'x', description: 'y'.repeat(200000) })
  check('C2 · cuerpo enorme → 413', big.status === 413, String(big.status))
  const sqli = await api('GET', `/api/tasks?subjectId=${encodeURIComponent("' OR '1'='1")}`)
  check('C2 · inyección SQL en la consulta → 400', sqli.status === 400)
  const bad = await api('GET', '/api/tasks/no-es-uuid')
  check('C2 · id mal formado → 404 sin detalles internos', bad.status === 404 && !/stack|SELECT|pg_|node_modules/i.test(bad.text))
  const malformed = await fetch(`${BASE}/api/tasks`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"title":' })
  check('C2 · JSON roto → 400', malformed.status === 400)
  check('C2 · el registro del servidor no tiene errores inesperados', !/\[Error Inesperado\]/.test(serverLog), (serverLog.match(/\[Error Inesperado\][^\n]*/) ?? [''])[0])
}

main()
  .catch((error) => {
    failed++
    console.error('\nERROR DE LA PRUEBA:', error.message)
  })
  .finally(() => {
    try {
      killServer()
    } catch {
      /* ya terminó */
    }
    try {
      if (LOCAL) localPsql('postgres', ['-qc', `DROP DATABASE IF EXISTS "${LOCAL_DB}" WITH (FORCE)`])
      else docker('rm', '-fv', DB_CONTAINER)
    } catch {
      /* ya no existe */
    }
    console.log(`\nResultado: ${passed} correctas, ${failed} fallidas.`)
    process.exit(failed === 0 ? 0 : 1)
  })
