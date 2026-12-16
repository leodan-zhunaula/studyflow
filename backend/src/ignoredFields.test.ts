// =============================================================================
// ignoredFields.test.ts — Aviso de campos ignorados (CP-009, variante «avisar y seguir»)
// =============================================================================
// Un campo desconocido NO hace fallar la petición: se procesa igual y la respuesta trae
// la cabecera X-Ignored-Fields con los nombres ignorados.
// -----------------------------------------------------------------------------

import request from 'supertest'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createApp } from './app.js'
import { ENV } from './config/env.js'
<<<<<<< HEAD
import { ignoredFieldsDeep, ignoredFieldsOf, knownFields, sanitizeFieldName } from './middlewares/ignoredFields.js'
import { reminderDeliveryKnownFields, settingsUpdateSchema } from './schemas/settings.schema.js'
=======
import { ignoredFieldsOf, ignoredFieldsOfNested, knownFields, sanitizeFieldName } from './middlewares/ignoredFields.js'
import { settingsNestedFields, settingsUpdateSchema } from './schemas/settings.schema.js'
>>>>>>> develop
import { taskBodySchema } from './schemas/task.schema.js'

const H = 'x-ignored-fields'

describe('funciones del aviso', () => {
  const known = knownFields(taskBodySchema)
  it('conoce los campos del esquema', () => {
    expect([...known]).toEqual(expect.arrayContaining(['title', 'dueDate', 'priority']))
  })
  it('lista solo los que sobran', () => {
    expect(ignoredFieldsOf({ title: 'a', dueDat: 'x', isAdmin: true }, known)).toEqual(['dueDat', 'isAdmin'])
  })
  it('lista los campos desconocidos anidados con su ruta', () => {
    expect(
      ignoredFieldsOfNested(
        { reminderDelivery: { mode: 'fixedTime', time: '08:00', extra: true } },
        knownFields(settingsUpdateSchema),
        settingsNestedFields,
      ),
    ).toEqual(['reminderDelivery.extra'])
  })
  it('solo trata como conocidos los campos de la variante seleccionada', () => {
    const known = knownFields(settingsUpdateSchema)
    expect(
      ignoredFieldsOfNested(
        { reminderDelivery: { mode: 'fixedTime', time: '08:00', from: '07:00' } },
        known,
        settingsNestedFields,
      ),
    ).toEqual(['reminderDelivery.from'])
    expect(
      ignoredFieldsOfNested(
        { reminderDelivery: { mode: 'window', from: '07:00', to: '20:00', time: '08:00' } },
        known,
        settingsNestedFields,
      ),
    ).toEqual(['reminderDelivery.time'])
  })
  it.each([[null], [[]], ['texto'], [5]])('un cuerpo que no es objeto (%j) no lista nada', (body) => {
    expect(ignoredFieldsOf(body, known)).toEqual([])
  })
  it('limpia nombres hostiles (no puede inyectar en una cabecera) y los acorta', () => {
    expect(sanitizeFieldName('a\r\nSet-Cookie: x')).toBe('a??Set-Cookie??x')
    expect(sanitizeFieldName('x'.repeat(100))).toHaveLength(40)
  })
})

describe('por HTTP: se avisa y la petición se procesa igual', () => {
  const app = createApp()

  it('POST /tasks con un campo desconocido crea la tarea (201) y avisa', async () => {
    const res = await request(app).post('/api/tasks').send({ title: 'Estudiar', dueDat: '2026-12-20', isAdmin: true })
    expect(res.status).toBe(201)
    expect(res.body.title).toBe('Estudiar')
    expect(res.body.dueDate).toBeNull() // la errata no se guardó…
    expect(res.headers[H]).toBe('dueDat, isAdmin') // …pero ahora se avisa
  })

  it('sin campos de más no hay cabecera', async () => {
    const res = await request(app).post('/api/tasks').send({ title: 'Limpia', dueDate: '2026-12-20' })
    expect(res.status).toBe(201)
    expect(res.headers[H]).toBeUndefined()
  })

  it('PUT /tasks/:id avisa y actualiza', async () => {
    const created = await request(app).post('/api/tasks').send({ title: 'Original' })
    const res = await request(app).put(`/api/tasks/${created.body.id}`).send({ title: 'Nuevo', tittle: 'x' })
    expect(res.status).toBe(200)
    expect(res.body.title).toBe('Nuevo')
    expect(res.headers[H]).toBe('tittle')
  })

  it('un error de validación real sigue siendo 400 (y el aviso no lo tapa)', async () => {
    const res = await request(app).post('/api/tasks').send({ title: 123, foo: 1 })
    expect(res.status).toBe(400)
    expect(res.body.error).toMatch(/title/)
  })

  it('materias: POST y PUT', async () => {
    const created = await request(app).post('/api/subjects').send({ name: 'Física X', colour: 'red' })
    expect(created.status).toBe(201)
    expect(created.headers[H]).toBe('colour')
    const updated = await request(app).put(`/api/subjects/${created.body.id}`).send({ name: 'Física Y', extra: 1 })
    expect(updated.status).toBe(200)
    expect(updated.headers[H]).toBe('extra')
  })

  it('ajustes: PUT /settings', async () => {
    const res = await request(app).put('/api/settings').send({ syncOnOpen: false, tema: 'oscuro' })
    expect(res.status).toBe(200)
    expect(res.body.syncOnOpen).toBe(false)
    expect(res.headers[H]).toBe('tema')
  })

  it('ajustes: ignora e informa campos desconocidos dentro de reminderDelivery', async () => {
    const res = await request(app).put('/api/settings').send({
      reminderDelivery: { mode: 'fixedTime', time: '09:00', extra: true },
    })
    expect(res.status).toBe(200)
    expect(res.body.reminderDelivery).toEqual({ mode: 'fixedTime', time: '09:00' })
    expect(res.headers[H]).toBe('reminderDelivery.extra')
  })

  it('el navegador puede leer la cabecera (CORS expone X-Ignored-Fields)', async () => {
    const res = await request(app).post('/api/tasks').set('Origin', ENV.FRONTEND_URL).send({ title: 'Con origen', zzz: 1 })
    expect(res.headers['access-control-expose-headers']).toContain('X-Ignored-Fields')
  })

  it('nombres hostiles no rompen la respuesta ni inyectan cabeceras', async () => {
    const res = await request(app).post('/api/tasks').send({ title: 'Hostil', 'a\r\nX-Evil: 1': 1 })
    expect(res.status).toBe(201)
    expect(res.headers['x-evil']).toBeUndefined()
  })

  it('muchos campos de más: se listan los 20 primeros y se corta', async () => {
    const extra = Object.fromEntries(Array.from({ length: 30 }, (_, i) => [`f${i}`, i]))
    const res = await request(app).post('/api/tasks').send({ title: 'Muchos', ...extra })
    expect(res.status).toBe(201)
    expect(String(res.headers[H]).endsWith('...')).toBe(true)
  })
})

// ---------------------------------------------------------------------------
// Campos desconocidos ANIDADOS: settings.reminderDelivery
// ---------------------------------------------------------------------------
describe('reminderDelivery: funciones del aviso', () => {
  const known = knownFields(settingsUpdateSchema)
  const nested = { reminderDelivery: reminderDeliveryKnownFields }
  it('lista los sobrantes anidados con su ruta', () => {
    expect(ignoredFieldsDeep({ reminderDelivery: { mode: 'fixedTime', time: '09:00', extra: 'x' } }, known, nested)).toEqual(['reminderDelivery.extra'])
    expect(ignoredFieldsDeep({ reminderDelivery: { mode: 'window', from: '08:00', to: '20:00', a: 1, b: 2 } }, known, nested)).toEqual(['reminderDelivery.a', 'reminderDelivery.b'])
  })
  it('junta primer nivel y anidados', () => {
    expect(ignoredFieldsDeep({ tema: 'x', reminderDelivery: { mode: 'fixedTime', time: '09:00', extra: 1 } }, known, nested)).toEqual(['tema', 'reminderDelivery.extra'])
  })
  it.each([[undefined], [null], ['x'], [[]], [{ mode: 'otro', extra: 1 }]])('un reminderDelivery no válido (%j) no lista anidados', (value) => {
    expect(ignoredFieldsDeep({ reminderDelivery: value }, known, nested)).toEqual([])
  })
})

describe('PUT /settings con campos desconocidos dentro de reminderDelivery (modo predeterminado)', () => {
  const app = createApp()
  const put = (body: unknown) => request(app).put('/api/settings').send(body as object)

  it('fixedTime + campo extra: 200, se guarda sin el extra y se avisa', async () => {
    const res = await put({ reminderDelivery: { mode: 'fixedTime', time: '09:00', extra: 'x' } })
    expect(res.status).toBe(200)
    expect(res.body.reminderDelivery).toEqual({ mode: 'fixedTime', time: '09:00' })
    expect(res.headers[H]).toBe('reminderDelivery.extra')
    const again = await request(app).get('/api/settings')
    expect(again.body.reminderDelivery).toEqual({ mode: 'fixedTime', time: '09:00' })
  })

  it('window + campos extra: 200 y se avisan todos', async () => {
    const res = await put({ reminderDelivery: { mode: 'window', from: '08:00', to: '20:00', a: 1, b: 2 } })
    expect(res.status).toBe(200)
    expect(res.body.reminderDelivery).toEqual({ mode: 'window', from: '08:00', to: '20:00' })
    expect(res.headers[H]).toBe('reminderDelivery.a, reminderDelivery.b')
  })

  it('primer nivel y anidado a la vez: un solo aviso con los dos', async () => {
    const res = await put({ tema: 'oscuro', reminderDelivery: { mode: 'fixedTime', time: '09:00', extra: 1 } })
    expect(res.status).toBe(200)
    expect(res.headers[H]).toBe('tema, reminderDelivery.extra')
  })

  it('sin sobrantes no hay cabecera', async () => {
    const res = await put({ reminderDelivery: { mode: 'fixedTime', time: '09:00' } })
    expect(res.status).toBe(200)
    expect(res.headers[H]).toBeUndefined()
  })

  it('un error real sigue siendo 400, con o sin campos de más', async () => {
    const res = await put({ reminderDelivery: { mode: 'fixedTime', time: '25:00', extra: 1 } })
    expect(res.status).toBe(400)
    expect(res.body.field).toBe('reminderDelivery')
  })

  it('nombres anidados hostiles no inyectan cabeceras', async () => {
    const res = await put({ reminderDelivery: { mode: 'fixedTime', time: '09:00', 'a\r\nX-Evil: 1': 1 } })
    expect(res.status).toBe(200)
    expect(res.headers['x-evil']).toBeUndefined()
  })
})

describe('PUT /settings con campos desconocidos dentro de reminderDelivery (REJECT_UNKNOWN_FIELDS=true)', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.resetModules()
  })

  it('responde 400 con la ruta completa y no guarda nada', async () => {
    vi.stubEnv('REJECT_UNKNOWN_FIELDS', 'true')
    vi.resetModules()
    const { createApp: createStrictApp } = await import('./app.js')
    const strict = createStrictApp()
    for (const body of [
      { mode: 'fixedTime', time: '09:00', extra: 'x' },
      { mode: 'window', from: '08:00', to: '20:00', extra: 'x' },
    ]) {
      const res = await request(strict).put('/api/settings').send({ reminderDelivery: body })
      expect(res.status).toBe(400)
      expect(res.body.error).toBe("Campos no permitidos: 'reminderDelivery.extra'.")
      expect(res.body.field).toBe('reminderDelivery')
    }
    // Nada se guardó: el valor sigue siendo el de partida.
    const after = await request(strict).get('/api/settings')
    expect(JSON.stringify(after.body.reminderDelivery)).not.toContain('extra')
  })

  it('con el interruptor activo, un cuerpo válido sigue funcionando', async () => {
    vi.stubEnv('REJECT_UNKNOWN_FIELDS', 'true')
    vi.resetModules()
    const { createApp: createStrictApp } = await import('./app.js')
    const res = await request(createStrictApp()).put('/api/settings').send({ reminderDelivery: { mode: 'fixedTime', time: '10:30' } })
    expect(res.status).toBe(200)
    expect(res.body.reminderDelivery).toEqual({ mode: 'fixedTime', time: '10:30' })
  })
})
