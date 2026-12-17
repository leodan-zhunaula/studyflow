// Flujos críticos tras integrar CP-008, CP-010, CP-011, Q-05 y Q-11: el frontend REAL en un navegador,
// el backend REAL y PostgreSQL. Cada prueba parte de los datos de ejemplo (fixtures.ts).
// Selectores: roles y nombres accesibles estables (respuesta a Q-16 en la bitácora), sin data-testid.
import type { APIRequestContext, Page } from '@playwright/test'
import { test, expect, API, MOODLE } from '../fixtures'
import { query } from '../support/db'

type TaskDto = { id: string; title: string; description: string; reminders: number[] | null; reminderAt: string | null; hasLocalChanges?: boolean; subjectId: string | null; priority: string; dueDate: string | null; dueTime: string | null; source: string }

const getTasks = async (request: APIRequestContext) => (await (await request.get(`${API}/tasks`)).json()) as TaskDto[]
const findTask = async (request: APIRequestContext, title: string) => (await getTasks(request)).find((t) => t.title === title)
const stats = async (request: APIRequestContext) => (await (await request.get(`${API}/stats`)).json()) as { completedTotal: number; open: number }

async function createViaApi(request: APIRequestContext, data: Record<string, unknown>) {
  const r = await request.post(`${API}/tasks`, { data })
  expect(r.status()).toBe(201)
  return (await r.json()) as TaskDto
}

// El tablero muestra solo 3 tarjetas por columna: se filtra por texto para que la tarjeta esté a la vista.
async function openEditor(page: Page, title: string) {
  await page.goto('/')
  await page.getByPlaceholder(/Buscar tareas/).first().fill(title)
  await page.getByRole('button', { name: `Editar ${title}` }).first().click({ force: true })
  await expect(page.getByLabel('Título', { exact: true })).toHaveValue(title)
}

const saveButton = (page: Page) => page.getByRole('button', { name: /Guardar cambios|Guardando/ })

test.describe('tareas', () => {
  test('crear una tarea y editarla desde la interfaz persiste en PostgreSQL', async ({ page, request }) => {
    await page.goto('/')
    await page.getByRole('button', { name: 'Añadir tarea' }).first().click()
    await page.getByLabel('Título', { exact: true }).fill('E2E crear y editar')
    await page.getByLabel(/^Descripción/).fill('Detalle inicial')
    await page.getByRole('button', { name: 'Crear tarea' }).click()
    await expect.poll(async () => (await findTask(request, 'E2E crear y editar'))?.description).toBe('Detalle inicial')

    await openEditor(page, 'E2E crear y editar')
    await page.getByLabel('Título', { exact: true }).fill('E2E editada')
    await saveButton(page).click()
    await expect.poll(async () => (await findTask(request, 'E2E editada'))?.title).toBe('E2E editada')
    expect(await findTask(request, 'E2E crear y editar')).toBeUndefined()
  })
})

test.describe('descripción de 3 000 caracteres (Q-05)', () => {
  test('3 001 se bloquea con aviso; 3 000 se crea', async ({ page, request }) => {
    await page.goto('/')
    await page.getByRole('button', { name: 'Añadir tarea' }).first().click()
    await page.getByLabel('Título', { exact: true }).fill('E2E descripción larga')
    const descripcion = page.getByLabel(/^Descripción/)
    await descripcion.fill('a'.repeat(3001))
    await expect(page.getByRole('alert').filter({ hasText: /3001\/3000/ })).toContainText('no puede tener más de 3000')
    await expect(page.getByRole('button', { name: 'Crear tarea' })).toBeDisabled()
    expect(await findTask(request, 'E2E descripción larga')).toBeUndefined() // no llegó al servidor

    await descripcion.fill('b'.repeat(3000))
    await expect(page.getByRole('button', { name: 'Crear tarea' })).toBeEnabled()
    await page.getByRole('button', { name: 'Crear tarea' }).click()
    await expect.poll(async () => (await findTask(request, 'E2E descripción larga'))?.description.length).toBe(3000)
  })

  test('una tarea de Moodle con descripción larga se edita en otro campo sin bloquearse', async ({ page, request }) => {
    expect((await request.post(`${API}/moodle/sync`)).status()).toBe(200)
    const t = (await findTask(request, 'Entrega E2E uno'))!
    await query('UPDATE tasks SET description = $1 WHERE id = $2', ['x'.repeat(3500), t.id]) // lo que Moodle pudo traer
    await openEditor(page, 'Entrega E2E uno')
    await expect(page.getByRole('alert')).toHaveCount(0) // sin error: no la tocó
    await page.getByLabel('Título', { exact: true }).fill('Entrega E2E uno editada')
    await expect(saveButton(page)).toBeEnabled()
    await saveButton(page).click()
    await expect.poll(async () => (await findTask(request, 'Entrega E2E uno editada'))?.description.length).toBe(3500)
  })
})

test.describe('recordatorio de la tarea (CP-010)', () => {
  // Fechas fijas en 2030 y `created_at` ajustado: la prueba no depende del día en que se ejecute.
  async function taskWithWindow(request: APIRequestContext, title: string) {
    const t = await createViaApi(request, { title, dueDate: '2030-06-20' })
    await query("UPDATE tasks SET created_at = '2030-06-10T15:00:00Z' WHERE id = $1", [t.id])
    return t
  }
  async function pickCustom(page: Page, day: number) {
    await page.getByRole('button', { name: 'Recordatorio: abrir selector' }).click()
    await page.getByRole('option', { name: /^Personalizado/ }).click()
    const panel = page.getByRole('dialog', { name: 'Elegir día y hora del aviso' })
    await panel.getByRole('gridcell', { name: new RegExp(`^\\S+ ${day} jun`, 'i') }).click()
    await page.keyboard.press('Escape') // cierra el panel (el valor ya está elegido)
  }

  test('un aviso válido se guarda y sobrevive a recargar', async ({ page, request }) => {
    const t = await taskWithWindow(request, 'E2E aviso válido')
    await openEditor(page, 'E2E aviso válido')
    await pickCustom(page, 15)
    await expect(page.getByRole('alert')).toHaveCount(0)
    await expect(saveButton(page)).toBeEnabled()
    await saveButton(page).click()
    await expect.poll(async () => (await findTask(request, 'E2E aviso válido'))?.reminderAt).not.toBeNull()
    const saved = (await findTask(request, 'E2E aviso válido'))!
    expect(new Date(saved.reminderAt!).getTime()).toBe(new Date('2030-06-15T20:00:00-05:00').getTime())
    expect(saved.reminders).toBeNull()
    expect(t.id).toBe(saved.id)

    await openEditor(page, 'E2E aviso válido') // recarga completa: lo lee del servidor
    await expect(page.getByRole('button', { name: 'Recordatorio: abrir selector' })).toContainText('15 jun')
  })

  test('un aviso ANTERIOR a la creación bloquea guardar y explica el motivo', async ({ page, request }) => {
    await taskWithWindow(request, 'E2E aviso anterior')
    await openEditor(page, 'E2E aviso anterior')
    await pickCustom(page, 8) // la tarea se creó el 10
    await expect(page.getByRole('alert').filter({ hasText: /anterior a la fecha en que se creó/ })).toBeVisible()
    await expect(saveButton(page)).toBeDisabled()
    expect((await findTask(request, 'E2E aviso anterior'))!.reminderAt).toBeNull() // nada se envió
  })

  test('un aviso POSTERIOR a la fecha límite bloquea guardar y explica el motivo', async ({ page, request }) => {
    await taskWithWindow(request, 'E2E aviso posterior')
    await openEditor(page, 'E2E aviso posterior')
    await pickCustom(page, 22) // vence el 20
    await expect(page.getByRole('alert').filter({ hasText: /posterior a la fecha límite/ })).toBeVisible()
    await expect(saveButton(page)).toBeDisabled()
    expect((await findTask(request, 'E2E aviso posterior'))!.reminderAt).toBeNull()
  })

  test('un preset se guarda como reminders y se muestra al volver', async ({ page, request }) => {
    await createViaApi(request, { title: 'E2E aviso preset', dueDate: '2030-06-20' })
    await openEditor(page, 'E2E aviso preset')
    await page.getByRole('button', { name: 'Recordatorio: abrir selector' }).click()
    await page.getByRole('option', { name: /^1 hora antes/ }).click()
    await saveButton(page).click()
    await expect.poll(async () => (await findTask(request, 'E2E aviso preset'))?.reminders).toEqual([60])
    await openEditor(page, 'E2E aviso preset')
    await expect(page.getByRole('button', { name: 'Recordatorio: abrir selector' })).toContainText('1 hora antes')
  })
})

test.describe('completar y estadística histórica (CP-011)', () => {
  const cardText = async (page: Page) => (await page.getByText('Completado · histórico').locator('xpath=../..').innerText()).replace(/\s+/g, ' ')
  const expected = (s: { completedTotal: number; open: number }) => `${Math.round((s.completedTotal / (s.completedTotal + s.open || 1)) * 100)} % (${s.completedTotal}/${s.completedTotal + s.open})`

  test('completar sube el histórico y borrar una completada no lo baja', async ({ page, request }) => {
    await createViaApi(request, { title: 'E2E para completar', dueDate: '2030-06-20' })
    const before = await stats(request)

    await page.goto('/')
    await page.getByPlaceholder(/Buscar tareas/).first().fill('E2E para completar')
    await page.getByRole('button', { name: 'Completar "E2E para completar"' }).click()
    await expect.poll(async () => (await stats(request)).completedTotal).toBe(before.completedTotal + 1)

    await page.getByPlaceholder(/Buscar tareas/).first().fill('')
    await page.getByRole('button', { name: 'Inicio' }).click()
    const afterComplete = await stats(request)
    await expect(page.getByText('Completado · histórico')).toBeVisible()
    await expect.poll(() => cardText(page)).toContain(expected(afterComplete))

    // El borrado automático de las 24 h (o borrarla a mano) NO debe bajar el histórico.
    const done = (await findTask(request, 'E2E para completar'))!
    expect((await request.delete(`${API}/tasks/${done.id}`)).status()).toBe(204)
    expect((await stats(request)).completedTotal).toBe(afterComplete.completedTotal)
    await page.reload()
    await page.getByRole('button', { name: 'Inicio' }).click()
    await expect.poll(() => cardText(page)).toContain(expected(await stats(request)))
    expect(await cardText(page)).toContain(`/${afterComplete.completedTotal + afterComplete.open})`)
  })

  test('la columna «Completadas» avisa del borrado a las 24 h', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByText('Las tareas completadas se borran solas 24 horas después de completarse.')).toBeVisible()
  })
})

test.describe('Mis cambios y reversión (CP-008)', () => {
  test('Moodle pisa mi edición y «Volver a mi versión» la restaura y la persiste', async ({ page, request }) => {
    expect((await request.post(`${API}/moodle/sync`)).status()).toBe(200)
    const imported = (await findTask(request, 'Entrega E2E uno'))!
    expect(imported.source).toBe('moodle')

    // 1. Yo edito el título.
    const mine = 'Mi título E2E'
    expect((await request.put(`${API}/tasks/${imported.id}`, { data: { title: mine, description: imported.description, subjectId: imported.subjectId, priority: imported.priority, dueDate: imported.dueDate, dueTime: imported.dueTime } })).status()).toBe(200)

    // 2. Moodle cambia el mismo evento y yo acepto lo de Moodle (se guarda mi versión como «moodleOverride»).
    const feed = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//StudyFlow E2E//ES',
      ['BEGIN:VEVENT', 'UID:1001@moodle.e2e', 'SUMMARY:Entrega E2E uno (Moodle cambió)', 'DESCRIPTION:Evento de prueba E2E', 'DTSTAMP:20270101T000000Z', 'LAST-MODIFIED:20270101T000000Z', 'DTSTART:20270115T150000Z', 'DTEND:20270115T150000Z', 'CATEGORIES:CURSO_E2E_001', 'END:VEVENT'].join('\r\n'),
      ['BEGIN:VEVENT', 'UID:1002@moodle.e2e', 'SUMMARY:Entrega E2E dos', 'DESCRIPTION:Evento de prueba E2E', 'DTSTART:20270120T150000Z', 'DTEND:20270120T150000Z', 'CATEGORIES:CURSO_E2E_001', 'END:VEVENT'].join('\r\n'),
      'END:VCALENDAR', ''].join('\r\n')
    expect((await request.post(`${MOODLE}/feed`, { data: feed })).status()).toBe(204)
    expect((await request.post(`${API}/moodle/sync`)).status()).toBe(200)
    const review = (await (await request.get(`${API}/review?type=changed`)).json()) as { id: string; task?: { id: string }; taskId?: string }[]
    const item = review.find((i) => i.task?.id === imported.id || i.taskId === imported.id)
    expect(item, 'debe existir el aviso «changed»').toBeTruthy()
    expect((await request.post(`${API}/review/${item!.id}/resolve`, { data: { action: 'acceptMoodle' } })).status()).toBe(200)
    expect((await findTask(request, 'Entrega E2E uno (Moodle cambió)'))?.hasLocalChanges).toBe(true)

    // 3. Desde la interfaz: ver «Mis cambios» y volver a mi versión.
    await openEditor(page, 'Entrega E2E uno (Moodle cambió)')
    const seccion = page.getByRole('region', { name: 'Mis cambios' })
    await expect(seccion).toContainText('Moodle actualizó el título')
    await seccion.getByRole('button', { name: 'Volver a mi versión' }).click()
    await expect(page.getByText(/Se restaurarán todos tus cambios a la vez: título/)).toBeVisible()
    // El diálogo de confirmación va dentro del editor: su botón es el último con ese nombre.
    await page.getByRole('button', { name: 'Volver a mi versión' }).last().click()
    await expect(seccion.getByText('Listo: la tarea volvió a tu versión.')).toBeVisible()

    // El formulario muestra lo restaurado (no el título de Moodle) y no deja guardar el viejo por accidente.
    await expect(page.getByLabel('Título', { exact: true })).toHaveValue(mine)
    await expect(saveButton(page)).toBeDisabled()
    expect((await findTask(request, mine))?.title).toBe(mine) // persistido en PostgreSQL
  })

  test('una tarea manual no muestra «Mis cambios»', async ({ page, request }) => {
    await createViaApi(request, { title: 'E2E manual sin historial' })
    await openEditor(page, 'E2E manual sin historial')
    await expect(page.getByRole('region', { name: 'Mis cambios' })).toHaveCount(0)
  })
})

test.describe('zona horaria (Q-11)', () => {
  test('con el navegador en otra zona, la cuenta guarda la del navegador al abrir', async ({ browser, request }) => {
    expect(((await (await request.get(`${API}/settings`)).json()) as { timezone: string }).timezone).toBe('America/Guayaquil')
    const context = await browser.newContext({ timezoneId: 'Europe/Madrid', locale: 'es-EC' })
    const page = await context.newPage()
    const put = page.waitForResponse((r) => r.url().endsWith('/api/settings') && r.request().method() === 'PUT')
    await page.goto('/')
    expect((await put).status()).toBe(200)
    expect(((await (await request.get(`${API}/settings`)).json()) as { timezone: string }).timezone).toBe('Europe/Madrid')
    await context.close()
  })

  test('con la misma zona no se envía ningún PUT', async ({ page }) => {
    const puts: string[] = []
    page.on('request', (r) => {
      if (r.url().endsWith('/api/settings') && r.method() === 'PUT') puts.push(r.url())
    })
    await page.goto('/')
    await expect(page.getByText('Repasar arquitectura en capas').first()).toBeVisible()
    expect(puts).toHaveLength(0)
  })
})
