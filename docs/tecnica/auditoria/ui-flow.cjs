// =============================================================================
// ui-flow.cjs — recorrido de usuario con Playwright (auditoría de develop)
// =============================================================================
// Comprueba el flujo navegador → nginx → API → PostgreSQL con la app de Docker:
// crear y editar una tarea, guardar un ajuste, conectar Moodle y sincronizar.
//
// Uso (con `docker compose up -d --build` y MOODLE_ENCRYPTION_KEY en .env):
//   necesita el paquete `playwright` con Chromium instalado (todavía no es
//   dependencia del repo: el E2E con Playwright es el hito 7 pendiente), p. ej.
//   NODE_PATH=$(npm root -g) node docs/tecnica/auditoria/ui-flow.cjs
// CREA DATOS en la BD: úsalo solo con datos de prueba.
//
// La URL de Moodle se guarda por la API con el calendario de ejemplo local
// (http://localhost:3000/api/dev/...): el formulario del frontend, con razón,
// solo acepta https, y el backend acepta http local solo fuera de producción.
// -----------------------------------------------------------------------------
const { chromium } = require('playwright')

const APP = process.env.APP || 'http://localhost:8080'
let failures = 0
const step = (ok, name, extra = '') => {
  if (!ok) failures++
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${name} ${extra}`)
}

;(async () => {
  const browser = await chromium.launch()
  const page = await browser.newPage({ viewport: { width: 1280, height: 860 } })
  page.setDefaultTimeout(8000)
  const net = []
  const bodies = []
  page.on('response', async (r) => {
    if (!r.url().includes('/api/')) return
    net.push(`${r.request().method()} ${r.url().replace(APP, '')} ${r.status()}`)
    bodies.push(await r.text().catch(() => ''))
  })
  const api = async (method, path, data) =>
    (await page.request.fetch(`${APP}/api${path}`, { method, data })).json()

  // 1. Crear una tarea solo con título (sin materia ni hora) y comprobar que persiste.
  await page.goto(APP)
  await page.waitForLoadState('networkidle')
  await page.getByRole('button', { name: 'Nueva tarea' }).first().click()
  await page.locator('#title').fill('UI: sin materia ni hora')
  await page.getByRole('button', { name: 'Crear tarea' }).click()
  await page.waitForTimeout(800)
  step(net.some((n) => n.startsWith('POST /api/tasks 201')), 'crear tarea solo con título')
  await page.reload()
  await page.waitForLoadState('networkidle')
  step((await page.getByText('UI: sin materia ni hora').count()) > 0, 'la tarea sigue tras recargar')

  // 2. Editarla: fecha y hora.
  await page.getByText('UI: sin materia ni hora').first().click()
  await page.getByRole('dialog').getByRole('button', { name: /Editar/ }).first().click()
  await page.locator('#task-due-date').fill('2026-12-24')
  await page.locator('#task-due-time').fill('09:15')
  await page.getByRole('button', { name: 'Guardar cambios' }).click()
  await page.waitForTimeout(800)
  step(net.some((n) => n.startsWith('PUT /api/tasks/') && n.endsWith('200')), 'editar fecha y hora')
  await page.keyboard.press('Escape')

  // 3. Un ajuste llega a la BD y sobrevive a la recarga.
  await page.getByLabel('Configuración').click()
  await page.locator('select:has(option[value="12h"])').selectOption('12h')
  await page.waitForTimeout(600)
  await page.reload()
  step((await api('GET', '/settings')).timeFormat === '12h', 'el ajuste «12 horas» se guarda en la BD')
  await api('PUT', '/settings', { timeFormat: '24h' })

  // 4. Conectar Moodle (por la API) y sincronizar desde la página Moodle.
  const saved = await api('PUT', '/moodle/connection', { url: 'http://localhost:3000/api/dev/moodle-sample.ics' })
  step(saved.configured === true, 'conexión con Moodle guardada', saved.error ?? '')
  await page.goto(APP)
  await page.waitForLoadState('networkidle')
  await page.getByRole('button', { name: 'Moodle' }).first().click()
  await page.getByRole('button', { name: 'Sincronizar ahora' }).click()
  await page.waitForTimeout(2000)
  step(net.includes('POST /api/moodle/sync 200'), 'sincronizar desde la página Moodle')

  // 5. Configuración › Sincronización refleja la sincronización (A-07).
  await page.getByLabel('Configuración').click()
  await page.getByRole('button', { name: 'Sincronización' }).first().click()
  await page.waitForTimeout(600)
  step(/eventos encontrados/.test(await page.locator('main').innerText()), 'Configuración muestra los eventos de la última sincronización')

  // 6. La URL de Moodle no aparece en ninguna respuesta de la API.
  step(!bodies.some((b) => b.includes('moodle-sample.ics')), 'la URL de Moodle nunca sale en las respuestas')

  // 7. Pantalla 51 «Sin conexión» (2026-12-14). Apaga el backend, recarga y
  //    comprueba el aviso; lo vuelve a encender y pulsa «Reintentar».
  //    Necesita permiso para `docker compose stop/start backend`.
  const { execSync } = require('node:child_process')
  execSync('docker compose stop backend', { stdio: 'ignore' })
  await page.goto(APP)
  const alert = page.getByRole('alert').filter({ hasText: 'No hay conexión con el servidor' })
  await alert.waitFor({ timeout: 8000 }).catch(() => page.screenshot({ path: '/tmp/ui-flow-offline.png' }))
  step((await alert.count()) === 1, 'sin backend: aviso «No hay conexión con el servidor»')
  step(/Sin conexión con el servidor/.test(await page.getByTestId('server-status').innerText()), 'sin backend: el pie lateral dice «Sin conexión»')
  step(await page.getByRole('button', { name: 'Nueva tarea' }).first().isDisabled(), 'sin backend: «Nueva tarea» desactivado')
  step(!(await page.locator('main').innerText()).includes('Error del servidor (502)'), 'sin backend: no se muestra el error técnico 502')
  execSync('docker compose start backend', { stdio: 'ignore' })
  for (let i = 0; i < 30; i++) {
    const ok = await fetch(`${APP}/api/health`).then((r) => r.ok).catch(() => false)
    if (ok) break
    await new Promise((r) => setTimeout(r, 1000))
  }
  await page.getByRole('button', { name: 'Reintentar' }).click()
  await page.waitForTimeout(1500)
  step((await alert.count()) === 0, 'al reconectar y pulsar Reintentar, el aviso desaparece')
  step((await page.getByText('UI: sin materia ni hora').count()) > 0, 'al reconectar se recargan las tareas')

  await browser.close()
  process.exit(failures ? 1 : 0)
})()
