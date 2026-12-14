// =============================================================================
// revision-blackbox.cjs — prueba de CAJA NEGRA de Revisión v0.4 contra la API real
// =============================================================================
// Recorre el ciclo completo con los calendarios de prueba de `backend/fixtures/sync/`
// (1-inicial → 2-siguiente → 3-reaparece) y comprueba lo que el FRONTEND necesita de la
// API: forma de los avisos, contadores, tareas ocultas, acciones y errores.
//
// Uso (CREA DATOS: úsalo solo contra un backend de pruebas en memoria, nunca contra el tuyo):
//   1. Copia el backend a una carpeta aparte y arráncalo con MOODLE_ENCRYPTION_KEY y PORT=3999.
//   2. node docs/tecnica/auditoria/revision-blackbox.cjs <carpeta-del-backend-copiado>
//   API=http://localhost:3999/api  (por defecto)
// El script reemplaza `fixtures/moodle-sample.ics` de ESA copia entre sincronizaciones.
// STOP_AT=sync2 lo detiene tras la segunda sincronización, con los avisos abiertos, para
// recorrer la interfaz a mano sobre datos reales (después se puede sincronizar con el 3.º calendario).
// -----------------------------------------------------------------------------
const fs = require('fs')
const path = require('path')

const API = process.env.API || 'http://localhost:3999/api'
const dir = process.argv[2]
if (!dir) throw new Error('Falta la carpeta del backend copiado (no se toca backend/ del repo).')
const sample = path.join(dir, 'fixtures', 'moodle-sample.ics')
const useFixture = (n) => fs.copyFileSync(path.join(dir, 'fixtures', 'sync', n), sample)

let failures = 0
const check = (ok, name, extra = '') => {
  if (!ok) failures++
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${name} ${extra}`)
}
const call = async (method, p, body) => {
  const res = await fetch(`${API}${p}`, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined })
  const text = await res.text()
  return { status: res.status, body: text ? JSON.parse(text) : null }
}

;(async () => {
  // --- conectar con el calendario de ejemplo local (solo fuera de producción) ---
  useFixture('1-inicial.ics')
  let r = await call('PUT', '/moodle/connection', { url: 'http://localhost:3999/api/dev/moodle-sample.ics' })
  check(r.status === 200 && r.body.configured === true, 'conectar Moodle (calendario de ejemplo)', `→ ${r.status}`)
  check(!JSON.stringify(r.body).includes('moodle-sample'), 'la respuesta no contiene la URL')

  // --- sync 1 ---
  r = await call('POST', '/moodle/sync')
  check(r.status === 200 && r.body.created >= 4 && r.body.review && r.body.duplicatesDiscarded === 0, 'sync 1: crea tareas y trae review/duplicatesDiscarded', JSON.stringify(r.body))
  check(r.body.archived === 0 && r.body.restored === 0, 'archived y restored siguen en 0')
  r = await call('GET', '/tasks')
  const tasks = r.body
  const byTitle = (t) => tasks.find((x) => x.title.includes(t))
  const entrega = byTitle('Entrega 1'), foro = byTitle('Foro 2'), cuestionario = byTitle('Cuestionario 3')
  check(!!entrega && !!foro && !!cuestionario, 'las tareas de la sync 1 existen', tasks.map((t) => t.title).join(' | '))
  check(foro.linkedToMoodle === true && 'moodleUpdatedAt' in foro && 'externalUrl' in foro, 'Task trae linkedToMoodle, moodleUpdatedAt y externalUrl')

  // --- el estudiante edita una, completa otra y crea un posible duplicado ---
  r = await call('PUT', `/tasks/${entrega.id}`, { title: 'Entrega 1 (mi versión)', priority: 'high' })
  check(r.status === 200, 'editar una importada', `→ ${r.status}`)
  r = await call('PATCH', `/tasks/${cuestionario.id}/toggle`)
  check(r.status === 200 && r.body.completed === true, 'completar una importada')
  const manual = (await call('POST', '/tasks', { title: 'Proyecto final', description: '', dueDate: '2026-11-25' })).body

  // --- sync 2 ---
  useFixture('2-siguiente.ics')
  r = await call('POST', '/moodle/sync')
  console.log('     resumen sync 2:', JSON.stringify(r.body))
  check(r.status === 200 && r.body.review.missing >= 1, 'sync 2: avisa «ya no está» (Foro 2)')
  check(r.body.review.changed >= 1, 'sync 2: avisa «cambió en Moodle» (editada o completada)')
  r = await call('POST', '/moodle/sync')
  check(r.body.review.missing === 0 && r.body.review.changed === 0 && r.body.review.duplicate === 0, 'una segunda sincronización idéntica no duplica avisos (idempotente)', JSON.stringify(r.body.review))

  // --- lo que lee el frontend ---
  const status = (await call('GET', '/moodle/status')).body
  const items = (await call('GET', '/review')).body
  const counts = { missing: 0, duplicate: 0, changed: 0, subject: 0 }
  for (const i of items) counts[i.type === 'returned' ? 'missing' : i.type]++
  check(status.reviewCount === items.length, 'GET /moodle/status: reviewCount = avisos abiertos', `${status.reviewCount} vs ${items.length}`)
  check(JSON.stringify(status.reviewCounts) === JSON.stringify(counts), 'GET /moodle/status: reviewCounts coincide con GET /review', JSON.stringify(status.reviewCounts))
  check(status.lastSyncSummary && typeof status.lastSyncSummary.created === 'number', 'status.lastSyncSummary trae el resumen guardado')
  check(!('url' in status) && !JSON.stringify(status).includes('http://localhost'), 'status nunca trae la URL')

  const missing = items.find((i) => i.type === 'missing')
  const changed = items.find((i) => i.type === 'changed')
  check(!!missing && !!changed, 'hay un aviso missing y uno changed', items.map((i) => i.type).join(','))
  check(Array.isArray(changed.changes) && changed.changes.length > 0 && changed.changes[0].field && 'before' in changed.changes[0] && 'after' in changed.changes[0], 'changed trae changes[{field,before,after}]', JSON.stringify(changed.changes))
  const list = (await call('GET', '/tasks')).body
  check(!list.some((t) => t.id === missing.taskId), 'la tarea «ya no está» NO sale en GET /tasks (el frontend debe pedirla por id)')
  r = await call('GET', `/tasks/${missing.taskId}`)
  check(r.status === 200 && r.body.id === missing.taskId, 'GET /tasks/:id sí devuelve la tarea oculta', `→ ${r.status}`)
  const dup = items.find((i) => i.type === 'duplicate')
  console.log(`     duplicado: ${dup ? `similitud ${dup.similarity}, tareas ${dup.taskId}/${dup.otherTaskId}` : 'ninguno (la regla de similitud no lo generó con estos datos)'}`)
  r = await call('GET', '/review?type=missing')
  check(r.status === 200 && r.body.every((i) => i.type === 'missing'), 'GET /review?type= filtra')
  r = await call('GET', '/review?foo=1')
  check(r.status === 400, 'GET /review?foo=1 → 400 (CP-003)', `→ ${r.status}`)
  r = await call('GET', '/review?type=raro')
  check(r.status === 400, 'GET /review?type=raro → 400', `→ ${r.status}`)

  if (process.env.STOP_AT === 'sync2') {
    console.log(failures === 0 ? '\nPARADO TRAS LA SYNC 2 con avisos abiertos (STOP_AT=sync2)' : `\n${failures} comprobaciones FALLARON`)
    process.exit(failures === 0 ? 0 : 1)
  }

  // --- acciones y errores ---
  r = await call('POST', `/review/${changed.id}/resolve`, { action: 'keepOne', keepTaskId: 'x' })
  check(r.status === 400, 'acción que no corresponde al tipo → 400', `→ ${r.status} ${JSON.stringify(r.body)}`)
  r = await call('POST', '/review/00000000-0000-4000-8000-000000000000/resolve', { action: 'keep' })
  check(r.status === 404, 'aviso inexistente → 404', `→ ${r.status}`)
  r = await call('POST', `/review/${changed.id}/resolve`, { action: 'keepMine' })
  check(r.status === 200 && r.body.resolved && 'task' in r.body, 'changed + keepMine → 200 { resolved, task }', `→ ${r.status}`)
  r = await call('POST', `/review/${changed.id}/resolve`, { action: 'keepMine' })
  check(r.status === 409, 'resolver dos veces → 409', `→ ${r.status}`)
  r = await call('POST', `/review/${missing.id}/resolve`, { action: 'keep' })
  check(r.status === 200 && r.body.task && r.body.task.linkedToMoodle === false, 'missing + keep → la tarea queda sin vínculo', `→ ${r.status}`)
  check((await call('GET', '/tasks')).body.some((t) => t.id === missing.taskId), 'tras «Conservar» la tarea vuelve a GET /tasks')

  // --- sync 3: reaparece lo conservado ---
  useFixture('3-reaparece.ics')
  r = await call('POST', '/moodle/sync')
  const returned = (await call('GET', '/review')).body.find((i) => i.type === 'returned')
  check(!!returned && returned.keptAt, 'sync 3: la tarea conservada que reaparece genera «returned» con keptAt', r.status.toString())
  if (returned) {
    r = await call('POST', `/review/${returned.id}/resolve`, { action: 'relink' })
    check(r.status === 200 && r.body.task.linkedToMoodle === true, 'returned + relink → vuelve a estar vinculada', `→ ${r.status}`)
  }
  const rest = (await call('GET', '/review')).body
  for (const i of rest) {
    const action = { duplicate: { action: 'keepBoth' }, changed: { action: 'acceptMoodle' }, missing: { action: 'discard' } }[i.type]
    if (!action) continue
    r = await call('POST', `/review/${i.id}/resolve`, action)
    check(r.status === 200, `resolver ${i.type} con ${action.action}`, `→ ${r.status}`)
  }
  const final = (await call('GET', '/moodle/status')).body
  check(final.reviewCount === 0, 'al resolver todo, reviewCount = 0', String(final.reviewCount))

  console.log(failures === 0 ? '\nTODO OK' : `\n${failures} comprobaciones FALLARON`)
  process.exit(failures === 0 ? 0 : 1)
})().catch((e) => {
  console.error(e)
  process.exit(2)
})
