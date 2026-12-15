// Humo: comprueba que la pila aislada funciona de punta a punta. Sirve de plantilla para los
// flujos reales (ver e2e/README.md): el frontend REAL habla con el backend REAL y PostgreSQL.
import { test, expect, API, MOODLE } from '../fixtures'

test.describe('pila aislada', () => {
  test('el backend responde y la base trae los datos de ejemplo', async ({ request }) => {
    const health = await request.get(`${API}/health`)
    expect(health.status()).toBe(200)
    const tasks = await request.get(`${API}/tasks`)
    expect(tasks.status()).toBe(200)
    const body = (await tasks.json()) as { title: string }[]
    expect(body.map((t) => t.title)).toContain('Repasar arquitectura en capas')
  })

  test('crear una tarea con solo el título (API) la persiste en PostgreSQL', async ({ request }) => {
    const created = await request.post(`${API}/tasks`, { data: { title: 'Tarea E2E mínima' } })
    expect(created.status()).toBe(201)
    const again = await request.get(`${API}/tasks`)
    expect((await again.json()).map((t: { title: string }) => t.title)).toContain('Tarea E2E mínima')
  })

  test('el Moodle falso sirve el calendario y la sincronización importa 2 tareas', async ({ request }) => {
    expect((await request.get(`${MOODLE}/feed.ics`)).status()).toBe(200)
    const sync = await request.post(`${API}/moodle/sync`)
    expect(sync.status()).toBe(200)
    const summary = await sync.json()
    expect(summary.created).toBe(2)
  })

  test('la aplicación carga en modo real y muestra las tareas del backend', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByText('Repasar arquitectura en capas').first()).toBeVisible()
  })
})
