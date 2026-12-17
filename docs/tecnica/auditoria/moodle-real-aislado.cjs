// =============================================================================
// moodle-real-aislado.cjs — Sincroniza con el Moodle REAL en una base de datos de prueba AISLADA
// =============================================================================
// Resuelve Q-01 y Q-02 sin tocar la base con tus materias: crea la base `studyflow_test_moodle_real`
// (borrada al terminar), levanta un backend propio en el puerto 3401 y sincroniza dos veces.
// Imprime SOLO estructura (cuántos eventos, formas de CATEGORIES, DTSTART y URL, resultados de la
// sincronización). NUNCA imprime la URL, el token, títulos, descripciones ni nombres de curso.
//
// Cómo ejecutarla (desde la raíz del repositorio):
//   node docs/tecnica/auditoria/moodle-real-aislado.cjs
// La URL del calendario se toma de MOODLE_ICAL_URL (entorno) o de un `.env`: el de la raíz, el de
// backend/ o el que indiques en MOODLE_ENV_FILE. Las credenciales de PostgreSQL, de DB_* (ver .env.example).
// -----------------------------------------------------------------------------
const fs = require('node:fs')
const path = require('node:path')
const { spawn } = require('node:child_process')

const ROOT = path.resolve(__dirname, '..', '..', '..')
const BACKEND = path.join(ROOT, 'backend')
// Nunca usar una TEST_DATABASE_URL ajena: este script hace DROP SCHEMA y solo debe tocar su base propia.
delete process.env.TEST_DATABASE_URL
process.env.TEST_DB_NAME = 'studyflow_test_moodle_real'
const { Client } = require(path.join(BACKEND, 'node_modules', 'pg'))
const pgdb = require(path.join(BACKEND, 'scripts', 'pg-test-db.cjs'))

const PORT = 3401
const BASE = `http://localhost:${PORT}/api`

function envFrom(file) {
  const out = {}
  if (!file || !fs.existsSync(file)) return out
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*?)\s*$/)
    if (m) out[m[1]] = m[2].replace(/^(["'])(.*)\1$/, '$2')
  }
  return out
}
const ICAL_URL =
  process.env.MOODLE_ICAL_URL ||
  envFrom(process.env.MOODLE_ENV_FILE).MOODLE_ICAL_URL ||
  envFrom(path.join(ROOT, '.env')).MOODLE_ICAL_URL ||
  envFrom(path.join(BACKEND, '.env')).MOODLE_ICAL_URL
if (!ICAL_URL) {
  console.error('Falta MOODLE_ICAL_URL (entorno, .env o MOODLE_ENV_FILE).')
  process.exit(2)
}
// Cualquier mensaje de error pasa por aquí: nunca debe aparecer la URL ni su token.
const scrub = (text) => String(text).split(ICAL_URL).join('<url>').replace(/authtoken=[^&\s"']+/gi, 'authtoken=<oculto>')

// ---- análisis ESTRUCTURAL del .ics (sin contenido) ----------------------------------------------
function unfold(text) {
  return text.replace(/\r?\n[ \t]/g, '')
}
function analyzeFeed(raw) {
  const events = unfold(raw).split(/BEGIN:VEVENT/).slice(1).map((b) => b.split(/END:VEVENT/)[0])
  const prop = (block, name) => {
    const m = block.match(new RegExp(`^${name}((?:;[^:\\r\\n]*)?):(.*)$`, 'mi'))
    return m ? { params: m[1], value: m[2].trim() } : null
  }
  const stats = { events: events.length, dtstart: { utc: 0, floating: 0, dateOnly: 0, tzid: 0, missing: 0 }, hoursUtc: {}, minutesUtc: {}, categories: { none: 0, codeLike: 0, text: 0, multiple: 0 }, codeShapes: {}, distinctCategories: new Set(), url: { present: 0, missing: 0, pathShapes: {} }, uid: { shapes: {} }, descriptionHasLink: 0 }
  for (const ev of events) {
    const dt = prop(ev, 'DTSTART')
    if (!dt) stats.dtstart.missing++
    else if (/VALUE=DATE(?!-)/i.test(dt.params) || /^\d{8}$/.test(dt.value)) stats.dtstart.dateOnly++
    else if (/TZID/i.test(dt.params)) stats.dtstart.tzid++
    else if (/Z$/.test(dt.value)) {
      stats.dtstart.utc++
      const m = dt.value.match(/T(\d{2})(\d{2})/)
      if (m) {
        stats.hoursUtc[m[1]] = (stats.hoursUtc[m[1]] || 0) + 1
        stats.minutesUtc[m[2]] = (stats.minutesUtc[m[2]] || 0) + 1
      }
    } else stats.dtstart.floating++

    const cat = prop(ev, 'CATEGORIES')
    if (!cat || !cat.value) stats.categories.none++
    else {
      const values = cat.value.split(',').map((s) => s.trim()).filter(Boolean)
      if (values.length > 1) stats.categories.multiple++
      for (const v of values) {
        stats.distinctCategories.add(v)
        if (/^[0-9_]+$/.test(v)) {
          stats.categories.codeLike++
          const shape = v.replace(/\d+/g, 'N')
          stats.codeShapes[shape] = (stats.codeShapes[shape] || 0) + 1
        } else stats.categories.text++
      }
    }
    const url = prop(ev, 'URL')
    if (!url || !url.value) stats.url.missing++
    else {
      stats.url.present++
      let shape = 'no-url'
      try {
        const u = new URL(url.value)
        shape = `${u.pathname.replace(/\d+/g, 'N')}${u.search ? '?' + [...u.searchParams.keys()].sort().join('&') : ''}`
      } catch {
        /* forma rara */
      }
      stats.url.pathShapes[shape] = (stats.url.pathShapes[shape] || 0) + 1
    }
    const uid = prop(ev, 'UID')
    if (uid) {
      const shape = uid.value.replace(/\d+/g, 'N').replace(/@.*/, '@<dominio>')
      stats.uid.shapes[shape] = (stats.uid.shapes[shape] || 0) + 1
    }
    const desc = prop(ev, 'DESCRIPTION')
    if (desc && /https?:\/\//i.test(desc.value)) stats.descriptionHasLink++
  }
  stats.distinctCategories = stats.distinctCategories.size
  return stats
}

// ---- utilidades ---------------------------------------------------------------------------------
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
async function api(method, route, body) {
  const res = await fetch(`${BASE}${route}`, { method, headers: body ? { 'Content-Type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined })
  const text = await res.text()
  let json = null
  try {
    json = JSON.parse(text)
  } catch {
    /* sin JSON */
  }
  return { status: res.status, json, text }
}
const shapeOfName = (name) => (/^[0-9_]+$/.test(name) ? 'código' : /\d{5,}/.test(name) ? 'texto con código' : 'texto')

async function main() {
  console.log('1) Base aislada…')
  const { url: dbUrl } = await pgdb.resolveTestDatabase()
  const db = new Client({ connectionString: dbUrl })
  await db.connect()
  await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;')
  await db.query(fs.readFileSync(path.join(BACKEND, 'db', 'schema.sql'), 'utf8'))
  await db.query("INSERT INTO users (id, email, name) VALUES ('00000000-0000-4000-8000-000000000001', 'aislada@studyflow.local', 'Prueba aislada')")

  console.log('2) Calendario real (solo estructura)…')
  let feedStats
  try {
    const res = await fetch(ICAL_URL, { redirect: 'follow' })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    feedStats = analyzeFeed(await res.text())
  } catch (e) {
    console.error('No se pudo leer el calendario:', scrub(e.message))
    await db.end()
    await pgdb.dropTestDatabase()
    process.exit(1)
  }
  console.log(JSON.stringify({ calendario: feedStats }, null, 2))

  console.log('3) Backend propio en :' + PORT + '…')
  const server = spawn(process.execPath, [path.join(BACKEND, 'node_modules', 'tsx', 'dist', 'cli.mjs'), 'src/server.ts'], {
    cwd: BACKEND,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: {
      ...process.env,
      PORT: String(PORT),
      NODE_ENV: 'development',
      DATABASE_URL: dbUrl,
      DEFAULT_USER_ID: '00000000-0000-4000-8000-000000000001',
      FRONTEND_URL: 'http://localhost:5173',
      MOODLE_ICAL_URL: ICAL_URL,
      MOODLE_ENCRYPTION_KEY: require('node:crypto').randomBytes(32).toString('hex'),
    },
  })
  let serverLog = ''
  server.stdout.on('data', (d) => (serverLog += d))
  server.stderr.on('data', (d) => (serverLog += d))
  let ok = false
  try {
    for (let i = 0; i < 60 && !ok; i++) {
      try {
        ok = (await fetch(`${BASE}/health`)).ok
      } catch {
        await sleep(500)
      }
    }
    if (!ok) throw new Error('el backend no arrancó')

    console.log('4) Primera sincronización…')
    const first = await api('POST', '/moodle/sync')
    console.log('   estado', first.status, scrub(JSON.stringify(first.json)))
    const tasks = (await api('GET', '/tasks')).json || []
    const subjects = (await api('GET', '/subjects')).json || []
    const review = (await api('GET', '/review')).json || []
    const reviewByType = review.reduce((acc, r) => ((acc[r.type] = (acc[r.type] || 0) + 1), acc), {})
    const moodleTasks = tasks.filter((t) => t.source === 'moodle')
    console.log(
      JSON.stringify(
        {
          tareasImportadas: moodleTasks.length,
          conFecha: moodleTasks.filter((t) => t.dueDate).length,
          conHora: moodleTasks.filter((t) => t.dueTime).length,
          horasEnPantalla: Object.entries(moodleTasks.reduce((a, t) => (t.dueTime ? ((a[t.dueTime] = (a[t.dueTime] || 0) + 1), a) : a), {})).sort(),
          conEnlace: moodleTasks.filter((t) => t.externalUrl).length,
          materias: subjects.length,
          formaDeNombresDeMateria: subjects.reduce((a, s) => ((a[shapeOfName(s.name)] = (a[shapeOfName(s.name)] || 0) + 1), a), {}),
          materiasConCodigoDeCurso: subjects.filter((s) => s.moodleCourseCode).length,
          avisosDeRevision: reviewByType,
        },
        null,
        2,
      ),
    )

    console.log('5) Segunda sincronización (no debe cambiar nada)…')
    const second = await api('POST', '/moodle/sync')
    console.log('   estado', second.status, scrub(JSON.stringify(second.json)))
    const again = (await api('GET', '/tasks')).json || []
    console.log('   mismas tareas:', again.length === tasks.length)
  } finally {
    server.kill()
    await sleep(500)
    if (/error|Error/.test(serverLog)) console.log('   (el registro del servidor contiene errores; revisar localmente)')
    if (serverLog.includes(ICAL_URL)) console.log('   ⚠ el registro del servidor contiene la URL')
    await db.end()
    await pgdb.dropTestDatabase()
    console.log('6) Base aislada borrada.')
  }
}
main().catch(async (e) => {
  console.error('Error:', scrub(e.message))
  try {
    await pgdb.dropTestDatabase()
  } catch {
    /* ya no existe */
  }
  process.exit(1)
})
