// Comprobación de lo que el backend añadió después de Revisión v0.4 (materias, cursos, CP-006/007, 409…)
// contra un backend REAL en :3999 (copia del backend, datos en memoria). No toca el backend de Leo (:3000).
// Uso: node docs/tecnica/auditoria/backend-integration-check.cjs <carpeta-copia-del-backend>
const fs = require('fs')
const path = require('path')
const B = 'http://localhost:3999/api'
const dir = process.argv[2]
if (!dir) throw new Error('Falta la carpeta de la copia del backend')
let failed = 0
const ok = (c, m, extra = '') => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m + (extra ? ' ' + extra : '')); if (!c) failed++ }
async function call(method, p, body) {
  const r = await fetch(B + p, { method, headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) })
  const text = await r.text()
  let json = null
  try { json = text ? JSON.parse(text) : null } catch { /* sin cuerpo */ }
  return { status: r.status, json, headers: r.headers }
}
const ics = (events) => ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//check//ES', ...events.flatMap(([uid, summary, date, cat]) => ['BEGIN:VEVENT', `UID:${uid}`, `SUMMARY:${summary}`, `DTSTART;VALUE=DATE:${date}`, `CATEGORIES:${cat}`, 'END:VEVENT']), 'END:VCALENDAR', ''].join('\r\n')

;(async () => {
  const stamp = Date.now() % 100000
  // --- Tareas y materias (preguntas del frontend) ---------------------------------------------
  const sub = await call('POST', '/subjects', { name: `Redes ${stamp}`, color: 'blue' })
  ok(sub.status === 201, 'crear materia → 201')
  const dup = await call('POST', '/subjects', { name: `redes ${stamp}`, color: 'rose' })
  ok(dup.status === 409 && /Ya existe una materia llamada/.test(dup.json.error), 'nombre repetido sin distinguir mayúsculas → 409 con «Ya existe una materia llamada…»', dup.json && dup.json.error)
  const t = await call('POST', '/tasks', { title: 'Tarea editor', description: '', subjectId: null, priority: 'medium', dueDate: '2026-12-20', dueTime: null })
  const put = await call('PUT', `/tasks/${t.json.id}`, { title: 'Tarea editor 2', description: 'd', subjectId: sub.json.id, priority: 'high', dueDate: '2026-12-21', dueTime: '18:30', completed: true })
  ok(put.status === 200 && put.json.completed === true && put.json.title === 'Tarea editor 2' && put.json.dueTime === '18:30', 'PUT /tasks/:id acepta `completed` en la misma petición (una sola llamada)')
  const noDate = await call('PUT', `/tasks/${t.json.id}`, { title: 'x', dueDate: null, dueTime: '10:00' })
  ok(noDate.status === 400, 'dueTime sin dueDate → 400', JSON.stringify(noDate.json))
  const arch = await call('GET', '/tasks/archived')
  ok(arch.status === 200 && Array.isArray(arch.json) && arch.json.length === 0, 'GET /tasks/archived → [] (obsoleto)')
  ok(arch.headers.get('deprecation') === 'true' && /\/api\/review/.test(arch.headers.get('link') || ''), 'trae las cabeceras Deprecation y Link')

  // --- Sincronización con materias de Moodle ---------------------------------------------------
  const sample = path.join(dir, 'fixtures', 'moodle-sample.ics')
  fs.writeFileSync(sample, ics([
    ['9001', 'Entrega A', '20261230', '03110287_0311714'],
    ['9002', 'Entrega B', '20261230', '03110287_0311714'],
    ['9003', 'Entrega C', '20261230', `Redes ${stamp}x`],
  ]))
  const conn = await call('PUT', '/moodle/connection', { url: 'http://localhost:3999/api/dev/moodle-sample.ics' })
  ok(conn.status === 200, 'conectar Moodle')
  // Dos sincronizaciones a la vez: la segunda debe recibir 409.
  const [s1, s2] = await Promise.all([call('POST', '/moodle/sync'), call('POST', '/moodle/sync')])
  const codes = [s1.status, s2.status].sort()
  ok(codes[0] === 200 && codes[1] === 409, 'dos sincronizaciones simultáneas → una 200 y otra 409', JSON.stringify(codes))
  const lose = [s1, s2].find((r) => r.status === 409)
  ok(lose && /sincronización en curso/i.test(lose.json.error), 'el 409 trae el texto «Ya hay una sincronización en curso…»', lose && lose.json.error)

  const status = await call('GET', '/moodle/status')
  const items = (await call('GET', '/review?type=subject')).json
  ok(Array.isArray(items) && items.length >= 1, 'GET /review?type=subject devuelve avisos', `(${items.length})`)
  ok(status.json.reviewCounts.subject === items.length, 'reviewCounts.subject coincide', `${status.json.reviewCounts.subject} vs ${items.length}`)
  const subs = (await call('GET', '/subjects')).json
  const nuevo = items.find((i) => !i.similarSubjectId)
  const parecido = items.find((i) => i.similarSubjectId)
  ok(!!nuevo && nuevo.courseCode === '03110287_0311714' && nuevo.importedTaskCount === 2 && nuevo.taskId === null, 'aviso «materia nueva»: courseCode, importedTaskCount=2, taskId null', nuevo && JSON.stringify({ c: nuevo.courseCode, n: nuevo.importedTaskCount }))
  ok(subs.some((s) => s.id === (nuevo && nuevo.subjectId) && s.moodleCourseCode === '03110287_0311714'), 'Subject.moodleCourseCode viene en GET /subjects')
  console.log('     parecido:', parecido ? JSON.stringify({ sim: parecido.similarity, similarSubjectId: parecido.similarSubjectId }) : 'no se generó (la heurística no lo consideró parecido)')

  if (nuevo) {
    const bad = await call('POST', `/review/${nuevo.id}/resolve`, { action: 'rename', name: `Redes ${stamp}` })
    ok(bad.status === 409, 'rename a un nombre que ya existe → 409', bad.json && bad.json.error)
    const empty = await call('POST', `/review/${nuevo.id}/resolve`, { action: 'rename', name: '  ' })
    ok(empty.status === 400 && empty.json.field === 'name', 'rename sin nombre → 400 field=name')
    const good = await call('POST', `/review/${nuevo.id}/resolve`, { action: 'rename', name: `Sistemas operativos ${stamp}` })
    ok(good.status === 200, 'rename → 200', JSON.stringify(good.json && good.json.resolved && good.json.resolved.type))
    const after = (await call('GET', '/subjects')).json.find((s) => s.id === nuevo.subjectId)
    ok(after && after.name === `Sistemas operativos ${stamp}`, 'la materia quedó con el nombre nuevo')
  }
  if (parecido) {
    const m = await call('POST', `/review/${parecido.id}/resolve`, { action: 'merge', intoSubjectId: parecido.similarSubjectId })
    ok(m.status === 200, 'merge → 200')
    const gone = (await call('GET', '/subjects')).json.some((s) => s.id === parecido.subjectId)
    ok(!gone, 'tras fusionar la materia de Moodle ya no existe')
  }

  // --- Reglas por curso -------------------------------------------------------------------------
  const rule = await call('PUT', '/moodle/courses/REDES-301', { subjectId: sub.json.id, policy: 'assign' })
  ok(rule.status === 200 && rule.json.code === 'REDES-301' && rule.json.policy === 'assign', 'PUT /moodle/courses/:code → 200 con la regla')
  const badPolicy = await call('PUT', '/moodle/courses/REDES-301', { subjectId: null, policy: 'otra' })
  ok(badPolicy.status === 400 && badPolicy.json.field === 'policy', 'policy inválida → 400 field=policy')
  const noSub = await call('PUT', '/moodle/courses/REDES-301', { policy: 'assign' })
  ok(noSub.status === 400, 'sin subjectId → 400', JSON.stringify(noSub.json))
  const list = await call('GET', '/moodle/courses')
  ok(list.status === 200 && list.json.some((r) => r.code === 'REDES-301'), 'GET /moodle/courses lista la regla guardada')

  // Flujo de la ventana 27: borrar con tasks=unassign y guardar la regla
  const del = await call('DELETE', `/subjects/${sub.json.id}?tasks=unassign`)
  ok(del.status === 204, 'DELETE /subjects/:id?tasks=unassign → 204')
  const after2 = (await call('GET', '/moodle/courses')).json.find((r) => r.code === 'REDES-301')
  ok(after2 && after2.subjectId === null, 'si se borra la materia a la que apunta una regla, la regla pasa a subjectId null')

  console.log(failed === 0 ? '\nTODO OK' : `\n${failed} FALLOS`)
  process.exit(failed === 0 ? 0 : 1)
})().catch((e) => { console.error(e); process.exit(2) })
