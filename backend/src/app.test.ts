// =============================================================================
// app.test.ts — Pruebas de INTEGRACIÓN de la API (HTTP real, sin abrir puertos)
// =============================================================================
// A diferencia de las pruebas de servicio (que llaman a funciones), aquí
// enviamos peticiones HTTP a la app completa: ruta → controlador → servicio →
// repositorio. Supertest arranca `app` en un puerto efímero y la destruye al
// terminar; por eso app.ts está separado de server.ts.
//
// `createApp()` crea repositorios NUEVOS con sus datos semilla (materias 'web',
// 'bd', 'ing'; tareas 'task-1' y 'task-2'), así cada prueba parte de cero.
//
// Estas pruebas fijan el CONTRATO que consume el frontend (frontend/src/api/):
// formas de las respuestas, códigos de estado y el cuerpo { error: string }.
// -----------------------------------------------------------------------------

import request from 'supertest'
import { beforeEach, describe, expect, it } from 'vitest'
import type express from 'express'
import { createApp } from './app.js'
import { createInMemoryRepositories } from './repositories/index.js'

let app: express.Application

beforeEach(() => {
  app = createApp()
})

describe('GET /api/health', () => {
  it('responde 200 con status ok', async () => {
    const res = await request(app).get('/api/health')
    expect(res.status).toBe(200)
    expect(res.body.status).toBe('ok')
  })
})

describe('rutas y cuerpos inválidos', () => {
  it('ruta inexistente → 404 con { error }', async () => {
    const res = await request(app).get('/api/nada')
    expect(res.status).toBe(404)
    expect(typeof res.body.error).toBe('string')
  })

  it('JSON mal formado → 400 con { error }', async () => {
    const res = await request(app).post('/api/tasks').set('Content-Type', 'application/json').send('{"title":')
    expect(res.status).toBe(400)
    expect(res.body.error).toMatch(/JSON/)
  })
})

describe('CORS', () => {
  it('permite el origen del frontend (Vite)', async () => {
    const res = await request(app).get('/api/health').set('Origin', 'http://localhost:5173')
    expect(res.headers['access-control-allow-origin']).toBe('http://localhost:5173')
  })
})

describe('/api/subjects', () => {
  it('GET lista las 3 materias semilla con la forma { id, name, color, moodleCourseCode }', async () => {
    const res = await request(app).get('/api/subjects')
    expect(res.status).toBe(200)
    expect(res.body).toHaveLength(3)
    expect(res.body[0]).toEqual({ id: 'web', name: 'Desarrollo Web', color: 'blue', moodleCourseCode: null })
  })

  it('GET /:id existente → 200; inexistente → 404', async () => {
    expect((await request(app).get('/api/subjects/bd')).status).toBe(200)
    const missing = await request(app).get('/api/subjects/nope')
    expect(missing.status).toBe(404)
    expect(typeof missing.body.error).toBe('string')
  })

  it('POST crea la materia (201), le pone id y se ve en el listado', async () => {
    const res = await request(app).post('/api/subjects').send({ name: '  Redes  ', color: 'rose' })
    expect(res.status).toBe(201)
    expect(res.body).toMatchObject({ name: 'Redes', color: 'rose' })
    expect(res.body.id).toBeTruthy()

    const list = await request(app).get('/api/subjects')
    expect(list.body).toHaveLength(4)
  })

  it('POST sin color asigna uno válido', async () => {
    const res = await request(app).post('/api/subjects').send({ name: 'Cálculo' })
    expect(res.status).toBe(201)
    expect(['blue', 'cyan', 'indigo', 'emerald', 'purple', 'rose', 'amber', 'sky']).toContain(res.body.color)
  })

  it('POST con nombre vacío → 400', async () => {
    const res = await request(app).post('/api/subjects').send({ name: '   ' })
    expect(res.status).toBe(400)
  })

  it('POST con color inválido → 400', async () => {
    const res = await request(app).post('/api/subjects').send({ name: 'X', color: 'fucsia' })
    expect(res.status).toBe(400)
  })

  it('POST con nombre repetido (sin distinguir mayúsculas) → 409', async () => {
    const res = await request(app).post('/api/subjects').send({ name: 'desarrollo WEB' })
    expect(res.status).toBe(409)
  })

  it('PUT renombra y cambia el color', async () => {
    const res = await request(app).put('/api/subjects/web').send({ name: 'Web Avanzado', color: 'amber' })
    expect(res.status).toBe(200)
    expect(res.body).toEqual({ id: 'web', name: 'Web Avanzado', color: 'amber', moodleCourseCode: null })
  })

  it('PUT con el nombre de OTRA materia → 409; de una inexistente → 404', async () => {
    expect((await request(app).put('/api/subjects/web').send({ name: 'Bases de Datos' })).status).toBe(409)
    expect((await request(app).put('/api/subjects/nope').send({ name: 'Z' })).status).toBe(404)
  })

  it('DELETE de una materia CON tareas → 409 y sigue existiendo', async () => {
    const res = await request(app).delete('/api/subjects/ing')
    expect(res.status).toBe(409)
    expect(res.body.error).toMatch(/tarea/)
    expect((await request(app).get('/api/subjects/ing')).status).toBe(200)
  })

  it('DELETE de una materia SIN tareas → 204 y luego 404', async () => {
    expect((await request(app).delete('/api/subjects/web')).status).toBe(204)
    expect((await request(app).get('/api/subjects/web')).status).toBe(404)
  })
})

describe('/api/tasks', () => {
  it('GET lista las tareas semilla con la forma que espera el frontend', async () => {
    const res = await request(app).get('/api/tasks')
    expect(res.status).toBe(200)
    expect(res.body).toHaveLength(2)
    expect(res.body[0]).toEqual(
      expect.objectContaining({
        id: expect.any(String),
        title: expect.any(String),
        description: expect.any(String),
        subjectId: expect.any(String),
        priority: expect.stringMatching(/^(low|medium|high)$/),
        completed: expect.any(Boolean),
        createdAt: expect.any(String),
        updatedAt: expect.any(String),
      }),
    )
    // dueDate es string 'AAAA-MM-DD' o null (nunca undefined)
    expect(res.body.every((t: { dueDate: unknown }) => t.dueDate === null || typeof t.dueDate === 'string')).toBe(true)
  })

  it('GET filtra por subjectId, completed y priority', async () => {
    expect((await request(app).get('/api/tasks?subjectId=bd')).body).toHaveLength(1)
    expect((await request(app).get('/api/tasks?completed=true')).body).toHaveLength(0)
    expect((await request(app).get('/api/tasks?priority=high')).body).toHaveLength(1)
  })

  it('GET con priority inválida → 400', async () => {
    expect((await request(app).get('/api/tasks?priority=urgente')).status).toBe(400)
  })

  it('GET /:id existente → 200; inexistente → 404', async () => {
    expect((await request(app).get('/api/tasks/task-1')).status).toBe(200)
    expect((await request(app).get('/api/tasks/nope')).status).toBe(404)
  })

  it('POST crea la tarea con valores por defecto (201)', async () => {
    const res = await request(app).post('/api/tasks').send({ title: '  Estudiar SQL ', subjectId: 'bd' })
    expect(res.status).toBe(201)
    expect(res.body).toMatchObject({
      title: 'Estudiar SQL',
      description: '',
      subjectId: 'bd',
      priority: 'medium',
      dueDate: null,
      completed: false,
    })
  })

  // v0.4: `{ title: 'A' }` (sin materia) ya NO es un error; ver la prueba de
  // «crear con solo el título» más abajo.
  it('POST valida: título vacío, materia inexistente, prioridad, fecha y hora inválidas → 400', async () => {
    const bad = [
      { title: '  ', subjectId: 'bd' },
      { title: 'A', subjectId: 'no-existe' },
      { title: 'A', subjectId: 'bd', priority: 'urgente' },
      { title: 'A', subjectId: 'bd', dueDate: '2026-02-31' },
      { title: 'A', subjectId: 'bd', dueDate: '31/12/2026' },
      { title: 'A', dueDate: '2026-11-01', dueTime: '24:00' },
      { title: 'A', dueDate: '2026-11-01', dueTime: '9:30' },
      { title: 'A', dueTime: '10:00' }, // hora sin fecha
      { title: 'A', subjectId: 42 },
    ]
    for (const body of bad) {
      const res = await request(app).post('/api/tasks').send(body)
      expect(res.status, JSON.stringify(body)).toBe(400)
      expect(typeof res.body.error).toBe('string')
    }
  })

  it('PUT actualiza campos y cambia updatedAt; dueDate null borra la fecha', async () => {
    const before = (await request(app).get('/api/tasks/task-1')).body
    const res = await request(app).put('/api/tasks/task-1').send({ title: 'Nuevo', priority: 'low', dueDate: null })
    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({ title: 'Nuevo', priority: 'low', dueDate: null })
    expect(res.body.updatedAt >= before.updatedAt).toBe(true)
  })

  it('PUT: tarea inexistente → 404; materia inexistente → 400; completed no booleano → 400', async () => {
    expect((await request(app).put('/api/tasks/nope').send({ title: 'x' })).status).toBe(404)
    expect((await request(app).put('/api/tasks/task-1').send({ subjectId: 'nope' })).status).toBe(400)
    expect((await request(app).put('/api/tasks/task-1').send({ completed: 'si' })).status).toBe(400)
  })

  it('PATCH /:id/toggle alterna completed (dos veces vuelve al original)', async () => {
    const first = await request(app).patch('/api/tasks/task-1/toggle')
    expect(first.status).toBe(200)
    expect(first.body.completed).toBe(true)
    const second = await request(app).patch('/api/tasks/task-1/toggle')
    expect(second.body.completed).toBe(false)
    expect((await request(app).patch('/api/tasks/nope/toggle')).status).toBe(404)
  })

  it('DELETE → 204 y luego 404', async () => {
    expect((await request(app).delete('/api/tasks/task-1')).status).toBe(204)
    expect((await request(app).get('/api/tasks/task-1')).status).toBe(404)
    expect((await request(app).delete('/api/tasks/task-1')).status).toBe(404)
  })
})

describe('PATCH /api/tasks/reassign-subject', () => {
  it('mueve las tareas de una materia a otra y devuelve { moved }', async () => {
    const res = await request(app).patch('/api/tasks/reassign-subject').send({ fromSubjectId: 'ing', toSubjectId: 'web' })
    expect(res.status).toBe(200)
    expect(res.body).toEqual({ moved: 1 })
    expect((await request(app).get('/api/tasks/task-1')).body.subjectId).toBe('web')
  })

  it('casos de error: mismas materias → 400, origen inexistente → 404, destino inexistente → 400, cuerpo incompleto → 400', async () => {
    const send = (body: object) => request(app).patch('/api/tasks/reassign-subject').send(body)
    expect((await send({ fromSubjectId: 'ing', toSubjectId: 'ing' })).status).toBe(400)
    expect((await send({ fromSubjectId: 'nope', toSubjectId: 'web' })).status).toBe(404)
    expect((await send({ fromSubjectId: 'ing', toSubjectId: 'nope' })).status).toBe(400)
    expect((await send({ fromSubjectId: 'ing' })).status).toBe(400)
  })
})

describe('flujo completo: borrar una materia con tareas (lo que hace el frontend)', () => {
  it('409 → reasignar tareas → ahora el DELETE funciona', async () => {
    expect((await request(app).delete('/api/subjects/ing')).status).toBe(409)
    expect((await request(app).patch('/api/tasks/reassign-subject').send({ fromSubjectId: 'ing', toSubjectId: 'web' })).status).toBe(200)
    expect((await request(app).delete('/api/subjects/ing')).status).toBe(204)
  })
})

// -----------------------------------------------------------------------------
// Reglas v0.4 · 3 y 4: materia opcional, hora opcional y borrar una materia
// con tareas (fusionar o dejar sin materia).
// -----------------------------------------------------------------------------
describe('v0.4: «Sin materia» y hora de entrega', () => {
  // Criterio de aceptación (docs/producto/REQUISITOS.md, Reglas v0.4 · 3):
  // «Dado solo un título, cuando creo la tarea, entonces se guarda con "Sin
  // materia" y prioridad Media».
  it('POST con solo el título → 201, «Sin materia», prioridad media y sin fecha ni hora', async () => {
    const res = await request(app).post('/api/tasks').send({ title: 'Llamar a la biblioteca' })
    expect(res.status).toBe(201)
    expect(res.body).toMatchObject({
      title: 'Llamar a la biblioteca',
      description: '',
      subjectId: null,
      priority: 'medium',
      dueDate: null,
      dueTime: null,
      completed: false,
      source: 'manual',
      externalUid: null,
    })
    // Persistió: se puede leer de nuevo y es la misma tarea.
    const again = await request(app).get(`/api/tasks/${res.body.id}`)
    expect(again.status).toBe(200)
    expect(again.body).toEqual(res.body)
  })

  it('POST con título de solo espacios → 400 y no crea nada', async () => {
    const before = (await request(app).get('/api/tasks')).body.length
    const res = await request(app).post('/api/tasks').send({ title: '   ' })
    expect(res.status).toBe(400)
    expect((await request(app).get('/api/tasks')).body.length).toBe(before)
  })

  it('POST con fecha y hora → 201 y la hora vuelve como HH:MM', async () => {
    const res = await request(app).post('/api/tasks').send({ title: 'Informe', dueDate: '2026-11-20', dueTime: '23:59' })
    expect(res.status).toBe(201)
    expect(res.body).toMatchObject({ dueDate: '2026-11-20', dueTime: '23:59' })
  })

  it('GET ?subjectId=none devuelve solo las tareas «Sin materia»', async () => {
    const created = (await request(app).post('/api/tasks').send({ title: 'Suelta' })).body
    const res = await request(app).get('/api/tasks?subjectId=none')
    expect(res.status).toBe(200)
    expect(res.body.map((t: { id: string }) => t.id)).toEqual([created.id])
  })

  it('PUT subjectId null deja la tarea «Sin materia»; dueDate null borra también la hora', async () => {
    const res = await request(app).put('/api/tasks/task-1').send({ subjectId: null, dueDate: null })
    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({ subjectId: null, dueDate: null, dueTime: null })
  })

  it('PUT con hora en una tarea sin fecha → 400 y no cambia nada', async () => {
    const res = await request(app).put('/api/tasks/task-2').send({ dueTime: '10:00' })
    expect(res.status).toBe(400)
    expect((await request(app).get('/api/tasks/task-2')).body.dueTime).toBeNull()
  })
})

describe('v0.4: borrar una materia con tareas', () => {
  it('?tasks=merge&into=web mueve sus tareas a «web» y borra la materia', async () => {
    expect((await request(app).delete('/api/subjects/ing?tasks=merge&into=web')).status).toBe(204)
    expect((await request(app).get('/api/subjects/ing')).status).toBe(404)
    expect((await request(app).get('/api/tasks/task-1')).body.subjectId).toBe('web')
  })

  it('?tasks=unassign deja sus tareas «Sin materia» y borra la materia', async () => {
    expect((await request(app).delete('/api/subjects/ing?tasks=unassign')).status).toBe(204)
    expect((await request(app).get('/api/tasks/task-1')).body.subjectId).toBeNull()
  })

  it('casos de error: destino inexistente o la misma materia → 400 y no cambia nada; opción desconocida → 400', async () => {
    expect((await request(app).delete('/api/subjects/ing?tasks=merge&into=nope')).status).toBe(400)
    expect((await request(app).delete('/api/subjects/ing?tasks=merge&into=ing')).status).toBe(400)
    expect((await request(app).delete('/api/subjects/ing?tasks=merge')).status).toBe(400)
    expect((await request(app).delete('/api/subjects/ing?tasks=borrar-todo')).status).toBe(400)
    expect((await request(app).get('/api/subjects/ing')).status).toBe(200)
    expect((await request(app).get('/api/tasks/task-1')).body.subjectId).toBe('ing')
  })
})

describe('Aislamiento entre cuentas', () => {
  it('una cuenta no ve ni puede modificar los recursos de otra (404) y userId nunca viaja en la respuesta', async () => {
    const userA = '11111111-1111-4111-8111-111111111111'
    const userB = '22222222-2222-4222-8222-222222222222'
    const sharedRepos = createInMemoryRepositories(userA)
    const appA = createApp(sharedRepos, { defaultUserId: userA })
    const appB = createApp(sharedRepos, { defaultUserId: userB })

    const subjectA = (await request(appA).post('/api/subjects').send({ name: 'Seguridad' })).body
    expect(subjectA).not.toHaveProperty('userId')

    const taskA = (await request(appA).post('/api/tasks').send({ title: 'Privada A', subjectId: subjectA.id })).body
    expect(taskA).not.toHaveProperty('userId')

    // La cuenta B empieza vacía: no ve las materias ni tareas de A.
    expect((await request(appB).get('/api/subjects')).body).toEqual([])
    expect((await request(appB).get('/api/tasks')).body).toEqual([])

    // Pedir, editar, alternar o borrar recursos de A desde B responde 404.
    expect((await request(appB).get(`/api/tasks/${taskA.id}`)).status).toBe(404)
    expect((await request(appB).put(`/api/tasks/${taskA.id}`).send({ title: 'Hack' })).status).toBe(404)
    expect((await request(appB).patch(`/api/tasks/${taskA.id}/toggle`)).status).toBe(404)
    expect((await request(appB).delete(`/api/tasks/${taskA.id}`)).status).toBe(404)

    expect((await request(appB).get(`/api/subjects/${subjectA.id}`)).status).toBe(404)
    expect((await request(appB).put(`/api/subjects/${subjectA.id}`).send({ name: 'Hack' })).status).toBe(404)
    expect((await request(appB).delete(`/api/subjects/${subjectA.id}`)).status).toBe(404)

    // B no puede crear una tarea apuntando a una materia de A (400), pero sí
    // puede crear una materia con el mismo nombre (no hay 409 entre cuentas).
    expect((await request(appB).post('/api/tasks').send({ title: 'Intento', subjectId: subjectA.id })).status).toBe(400)
    expect((await request(appB).post('/api/subjects').send({ name: 'Seguridad' })).status).toBe(201)

    // Los datos de A siguen intactos.
    expect((await request(appA).get(`/api/tasks/${taskA.id}`)).body.title).toBe('Privada A')
  })

  it('DEFAULT_USER_ID inválido falla al crear la API', () => {
    expect(() => createApp(createInMemoryRepositories(), { defaultUserId: 'no-es-uuid' })).toThrow()
  })
})
