// Comprobación de integración (caja negra) de lo que el frontend consume tras CP-008, CP-010, CP-011, Q-05 y Q-11.
// Se ejecuta contra un backend REAL con PostgreSQL de PRUEBAS (docker-compose.qa.yml, API en :3998). Nunca contra
// el Docker de Leo. Crea sus propias tareas y no depende de datos previos salvo la tarea de Moodle del seed.
// Asume una base RECIÉN SEMBRADA (compose QA recién creado): no es idempotente si la base ya se usó a mano.
// Uso:  QA_FEED=<ruta de qa-moodle-sample.ics> node docs/tecnica/auditoria/frontend-integration-check.cjs        (BASE por defecto http://localhost:3998/api)
//       QA_DB="docker exec studyflow-qa-db psql -U studyflow_qa -d studyflow_qa -tAc" para la parte con SQL (opcional)
const { execSync } = require('child_process')
const B = process.env.BASE || 'http://localhost:3998/api'
let failed = 0
const ok = (c, m, extra = '') => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m + (extra ? '  → ' + extra : '')); if (!c) failed++ }
async function call(method, p, body) {
  const r = await fetch(B + p, { method, headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) })
  const text = await r.text()
  let json = null
  try { json = text ? JSON.parse(text) : null } catch { /* sin cuerpo */ }
  return { status: r.status, json }
}
const day = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10) }
const at = (n, hh) => new Date(`${day(n)}T${hh}:00`).toISOString() // ISO con zona (Z), como envía el frontend
const base = (over = {}) => ({ title: 'Tarea QA', description: '', subjectId: null, priority: 'medium', dueDate: day(10), dueTime: null, ...over })
const sql = (q) => execSync(`docker exec studyflow-qa-db psql -U studyflow_qa -d studyflow_qa -tAc "${q}"`).toString().trim()

;(async () => {
  console.log(`== Integración frontend ↔ backend (${B}) ==`)

  // --- Zona horaria (Q-11) ------------------------------------------------------------------------------------
  const s0 = (await call('GET', '/settings')).json
  const putTz = await call('PUT', '/settings', { timezone: 'Europe/Madrid' })
  ok(putTz.status === 200 && putTz.json.timezone === 'Europe/Madrid', 'PUT /settings { timezone } guarda la zona del navegador', putTz.json && putTz.json.timezone)
  ok((await call('GET', '/settings')).json.timezone === 'Europe/Madrid', 'la zona persiste al volver a leer')
  const badTz = await call('PUT', '/settings', { timezone: 'No/Existe' })
  ok(badTz.status === 400, 'una zona inexistente → 400 (el frontend no reintenta en bucle)', JSON.stringify(badTz.json))
  await call('PUT', '/settings', { timezone: s0.timezone })

  // --- Descripción (Q-05) -------------------------------------------------------------------------------------
  const c3000 = await call('POST', '/tasks', base({ description: 'a'.repeat(3000) }))
  ok(c3000.status === 201 && c3000.json.description.length === 3000, 'crear a mano con 3000 caracteres → 201')
  const c3001 = await call('POST', '/tasks', base({ description: 'a'.repeat(3001) }))
  ok(c3001.status === 400 && c3001.json.field === 'description', 'crear a mano con 3001 → 400 con field "description"', JSON.stringify(c3001.json))
  const p3001 = await call('PUT', `/tasks/${c3000.json.id}`, base({ description: 'b'.repeat(3001) }))
  ok(p3001.status === 400 && p3001.json.field === 'description', 'editar la descripción a 3001 → 400')

  // --- Recordatorios (CP-010) ---------------------------------------------------------------------------------
  const t = (await call('POST', '/tasks', base({ title: 'Con recordatorio', dueDate: day(10) }))).json
  const put = (body) => call('PUT', `/tasks/${t.id}`, base({ title: 'Con recordatorio', dueDate: day(10), ...body }))
  let r = await put({ reminders: [60] })
  ok(r.status === 200 && JSON.stringify(r.json.reminders) === '[60]' && r.json.reminderAt === null, 'reminders [60] se guarda y se devuelve', JSON.stringify(r.json.reminders))
  r = await put({ reminders: [] })
  ok(r.status === 200 && JSON.stringify(r.json.reminders) === '[]', 'reminders [] = sin recordatorio')
  r = await put({ reminders: null })
  ok(r.status === 200 && r.json.reminders === null, 'reminders null = usar el general')
  r = await put({ reminders: [262801] })
  ok(r.status === 400 && r.json.field === 'reminders', 'antelación de más de 6 meses → 400 field "reminders"')
  const good = at(5, '20:00')
  r = await put({ reminderAt: good })
  ok(r.status === 200 && new Date(r.json.reminderAt).getTime() === new Date(good).getTime(), 'reminderAt válido (con zona) se guarda y vuelve en UTC', r.json.reminderAt)
  r = await put({ reminderAt: at(-3, '20:00') })
  ok(r.status === 400 && r.json.field === 'reminderAt', 'reminderAt ANTERIOR a createdAt → 400 field "reminderAt" (regla de Leo)', r.json.error)
  r = await put({ reminderAt: at(11, '20:00') })
  ok(r.status === 400 && r.json.field === 'reminderAt', 'reminderAt POSTERIOR a la fecha límite → 400 field "reminderAt"', r.json.error)
  r = await put({ reminderAt: `${day(5)}T20:00:00` })
  ok(r.status === 400, 'reminderAt SIN zona → 400 (el frontend siempre envía toISOString())', r.json.error)
  r = await put({ reminderAt: good, dueDate: day(2) })
  ok(r.status === 400 && r.json.field === 'reminderAt', 'mover la fecha límite antes del aviso guardado → 400')
  r = await put({ reminderAt: null, reminders: [1440] })
  ok(r.status === 200 && r.json.reminderAt === null && JSON.stringify(r.json.reminders) === '[1440]', 'volver a un preset limpia reminderAt')
  const back = (await call('GET', `/tasks/${t.id}`)).json
  ok(JSON.stringify(back.reminders) === '[1440]' && back.reminderAt === null, 'tras releer la tarea, el recordatorio sigue (persistido)')

  // --- Estadística histórica (CP-011) -------------------------------------------------------------------------
  const st0 = (await call('GET', '/stats')).json
  const e = (await call('POST', '/tasks', base({ title: 'Para completar' }))).json
  const st1 = (await call('GET', '/stats')).json
  ok(st1.open === st0.open + 1 && st1.completedTotal === st0.completedTotal, 'crear una tarea suma a `open`', JSON.stringify(st1))
  await call('PUT', `/tasks/${e.id}`, base({ title: 'Para completar', completed: true }))
  const st2 = (await call('GET', '/stats')).json
  ok(st2.completedTotal === st0.completedTotal + 1 && st2.open === st0.open, 'completar sube completedTotal y baja open', JSON.stringify(st2))
  await call('DELETE', `/tasks/${e.id}`)
  const st3 = (await call('GET', '/stats')).json
  ok(st3.completedTotal === st2.completedTotal, 'BORRAR una completada NO baja completedTotal (histórico)', JSON.stringify(st3))
  const f = (await call('POST', '/tasks', base({ title: 'Completar y desmarcar' }))).json
  await call('PUT', `/tasks/${f.id}`, base({ title: 'Completar y desmarcar', completed: true }))
  await call('PUT', `/tasks/${f.id}`, base({ title: 'Completar y desmarcar', completed: false }))
  ok((await call('GET', '/stats')).json.completedTotal === st3.completedTotal, 'desmarcar «completada» sí baja el contador')

  // --- Mis cambios (hito 5, CP-008) ---------------------------------------------------------------------------
  const all = (await call('GET', '/tasks')).json
  const mood = all.find((x) => x.source === 'moodle' && x.linkedToMoodle)
  if (!mood) { ok(false, 'hay una tarea vinculada a Moodle en el seed') } else {
    const origTitle = mood.title
    const none = await call('POST', `/tasks/${mood.id}/revert`)
    ok(none.status === 409, 'revertir sin cambios locales → 409', JSON.stringify(none.json))
    const edit = await call('PUT', `/tasks/${mood.id}`, { ...base(), title: 'Editada por mí', description: mood.description, subjectId: mood.subjectId, priority: mood.priority, dueDate: mood.dueDate, dueTime: mood.dueTime })
    ok(edit.status === 200 && edit.json.hasLocalChanges === true, 'editar una tarea de Moodle marca hasLocalChanges', JSON.stringify(edit.json.hasLocalChanges))
    const ch = await call('GET', `/tasks/${mood.id}/changes`)
    const mine = (ch.json || []).filter((c) => c.kind === 'mine')
    ok(ch.status === 200 && mine.length >= 1 && mine[0].field === 'title' && mine[0].myValue === 'Editada por mí' && mine[0].moodleValue === origTitle, 'GET changes devuelve la versión kind "mine" (título)', JSON.stringify(mine[0]))
    ok(ch.json.every((c) => c.versionId && c.changedAt && ['mine', 'moodleOverride'].includes(c.kind)), 'cada fila trae versionId, changedAt y kind válido')
    const rev = await call('POST', `/tasks/${mood.id}/revert`)
    ok(rev.status === 409, 'revertir cuando el campo YA vale mi versión → 409 (no hay nada que restaurar)', JSON.stringify(rev.json))
    const manual = await call('POST', `/tasks/${t.id}/revert`)
    ok(manual.status === 409, 'revertir una tarea manual → 409')
    ok((await call('GET', '/tasks/00000000-0000-4000-8000-0000000000aa/changes')).status === 404, 'changes de una tarea inexistente → 404')
    // Restaurar lo que tocamos en la tarea del seed, para dejar la base de pruebas como estaba.
    await call('PUT', `/tasks/${mood.id}`, { ...base(), title: origTitle, description: mood.description, subjectId: mood.subjectId, priority: mood.priority, dueDate: mood.dueDate, dueTime: mood.dueTime })
  }

  // --- «Volver a mi versión» de verdad: Moodle pisa mi edición y la restauro --------------------------------------
  // Necesita escribir el calendario de ejemplo que el backend sirve (archivo montado desde el host): QA_FEED=<ruta>.
  if (process.env.QA_FEED) {
    const fs = require('fs')
    const original = fs.readFileSync(process.env.QA_FEED, 'utf8')
    try {
      const conn = await call('PUT', '/moodle/connection', { url: 'http://localhost:3000/api/dev/moodle-sample.ics' })
      ok(conn.status === 200, 'conectar con el calendario de ejemplo', String(conn.status))
      const s1 = await call('POST', '/moodle/sync')
      ok(s1.status === 200, 'primera sincronización', String(s1.status))
      const imported = (await call('GET', '/tasks')).json.find((x) => x.source === 'moodle' && /Foro: Presenta tu proyecto/.test(x.title))
      ok(!!imported, 'la tarea «Foro» llegó de Moodle')
      if (imported) {
        const mine = 'Foro (mi título)'
        await call('PUT', `/tasks/${imported.id}`, { ...base(), title: mine, description: imported.description, subjectId: imported.subjectId, priority: imported.priority, dueDate: imported.dueDate, dueTime: imported.dueTime })
        // Moodle cambia el título del evento y marca la modificación más reciente.
        fs.writeFileSync(process.env.QA_FEED, original.replace('SUMMARY:Foro: Presenta tu proyecto cierra', 'SUMMARY:Foro: Presenta tu proyecto (cambiado en Moodle) cierra').replace(/(UID:1002@moodle.ejemplo.edu[\s\S]*?DTSTAMP:)\d+T\d+Z/, '$120261217T150000Z'))
        const s2 = await call('POST', '/moodle/sync')
        ok(s2.status === 200 && s2.json.review && s2.json.review.changed >= 1, 'Moodle cambió una tarea que edité → aviso «changed» en Revisión', JSON.stringify(s2.json && s2.json.review))
        const item = ((await call('GET', '/review?type=changed')).json || []).find((i) => i.taskId === imported.id || (i.task && i.task.id === imported.id))
        ok(!!item, 'existe el aviso de cambio para esa tarea')
        if (item) {
          const acc = await call('POST', `/review/${item.id}/resolve`, { action: 'acceptMoodle' })
          ok(acc.status === 200, 'Aceptar lo de Moodle', String(acc.status))
          const ch2 = (await call('GET', `/tasks/${imported.id}/changes`)).json
          ok(ch2.some((c) => c.kind === 'moodleOverride' && c.field === 'title' && c.myValue === mine), 'se guardó mi versión como moodleOverride', JSON.stringify(ch2.map((c) => c.kind + ':' + c.field)))
          const cur = (await call('GET', `/tasks/${imported.id}`)).json
          ok(cur.title !== mine, 'ahora la tarea muestra lo de Moodle', cur.title)
          const rev2 = await call('POST', `/tasks/${imported.id}/revert`)
          ok(rev2.status === 200 && rev2.json.title === mine, 'POST revert → 200 y el título vuelve a MI versión', rev2.json && rev2.json.title)
          const rev3 = await call('POST', `/tasks/${imported.id}/revert`)
          ok(rev3.status === 409, 'revertir otra vez → 409 (ya está restaurado)')
        }
      }
    } finally {
      fs.writeFileSync(process.env.QA_FEED, original) // deja el archivo del repo tal como estaba
    }
  } else {
    console.log('--  (omitido) «Volver a mi versión» con Moodle: define QA_FEED=<ruta del .ics montado> para ejecutarlo')
  }

  // --- Moodle con descripción larga (Q-05): se fuerza por SQL en la BASE DE PRUEBAS -----------------------------
  try {
    const mood2 = (await call('GET', '/tasks')).json.find((x) => x.source === 'moodle' && x.linkedToMoodle)
    sql(`update tasks set description = repeat('x', 3500) where id = '${mood2.id}'`)
    const long = (await call('GET', `/tasks/${mood2.id}`)).json
    ok(long.description.length === 3500, 'una tarea de Moodle puede traer más de 3000 caracteres (no se trunca)')
    const other = await call('PUT', `/tasks/${mood2.id}`, { ...base(), title: 'Otro título', description: long.description, subjectId: long.subjectId, priority: long.priority, dueDate: long.dueDate, dueTime: long.dueTime })
    ok(other.status === 200, 'editar OTRO campo reenviando la misma descripción larga → 200 (no bloquea)', String(other.status))
    const grow = await call('PUT', `/tasks/${mood2.id}`, { ...base(), title: 'Otro título', description: long.description + 'y', subjectId: long.subjectId, priority: long.priority, dueDate: long.dueDate, dueTime: long.dueTime })
    ok(grow.status === 400 && grow.json.field === 'description', 'cambiar la descripción larga y seguir pasando de 3000 → 400', String(grow.status))
    sql(`update tasks set description = '' where id = '${mood2.id}'`)
  } catch (e2) {
    ok(false, 'parte con SQL de la base de pruebas', String(e2.message).slice(0, 120))
  }

  console.log(failed === 0 ? '\nTODO OK' : `\n${failed} FALLO(S)`)
  process.exit(failed === 0 ? 0 : 1)
})().catch((e) => { console.error(e); process.exit(2) })
