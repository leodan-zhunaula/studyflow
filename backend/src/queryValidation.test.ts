// =============================================================================
// queryValidation.test.ts — CP-003: 400 ante parámetros raros o inesperados
// =============================================================================
// Antes la API ignoraba lo que no entendía (?completed=foo → 200 como false).
// Estas pruebas fijan la regla aprobada por Leo el 2026-12-14: si un valor o
// un parámetro está fuera de lo que espera la API, la respuesta es 400 con
// { error } y NO se ejecuta la operación.
// -----------------------------------------------------------------------------

import request from 'supertest'
import { beforeEach, describe, expect, it } from 'vitest'
import type express from 'express'
import { createApp } from './app.js'

let app: express.Application

beforeEach(() => {
  app = createApp()
})

async function expect400(path: string, method: 'get' | 'delete' | 'put' | 'post' = 'get') {
  const res = await request(app)[method](path)
  expect(res.status, `${method.toUpperCase()} ${path}`).toBe(400)
  expect(typeof res.body.error).toBe('string')
  return res
}

describe('GET /api/tasks — valores de los filtros', () => {
  it('completed solo admite exactamente true o false', async () => {
    expect((await request(app).get('/api/tasks?completed=true')).status).toBe(200)
    expect((await request(app).get('/api/tasks?completed=false')).status).toBe(200)
    for (const value of ['foo', 'TRUE', 'False', '1', '0', 'yes', '']) {
      await expect400(`/api/tasks?completed=${value}`)
    }
  })

  it('subjectId admite un id o none, y rechaza textos con forma rara', async () => {
    expect((await request(app).get('/api/tasks?subjectId=bd')).status).toBe(200)
    expect((await request(app).get('/api/tasks?subjectId=none')).status).toBe(200)
    // Un id que no existe NO es un error: el filtro simplemente no encuentra nada.
    const unknown = await request(app).get('/api/tasks?subjectId=99999999-9999-4999-8999-999999999999')
    expect(unknown.status).toBe(200)
    expect(unknown.body).toEqual([])
    await expect400('/api/tasks?subjectId=')
    await expect400(`/api/tasks?subjectId=${encodeURIComponent("bd' OR 1=1 --")}`)
    await expect400(`/api/tasks?subjectId=${'a'.repeat(65)}`)
    await expect400('/api/tasks?subjectId=..%2F..%2Fetc')
  })

  it('priority sigue rechazando valores fuera de la lista', async () => {
    await expect400('/api/tasks?priority=urgente')
    await expect400('/api/tasks?priority=HIGH')
  })

  it('un parámetro repetido o con forma de objeto → 400', async () => {
    await expect400('/api/tasks?completed=true&completed=false')
    await expect400('/api/tasks?priority[$ne]=low')
    await expect400('/api/tasks?subjectId[]=bd')
  })

  it('un parámetro desconocido (o con errata) → 400 y dice cuáles se admiten', async () => {
    const res = await expect400('/api/tasks?compelted=true')
    expect(res.body.error).toContain('compelted')
    expect(res.body.error).toContain('subjectId, completed, priority')
  })
})

describe('rutas que no admiten parámetros de consulta', () => {
  it.each([
    ['get', '/api/subjects?x=1'],
    ['get', '/api/subjects/bd?debug=true'],
    ['get', '/api/tasks/task-1?expand=all'],
    ['get', '/api/tasks/archived?all=1'],
    ['get', '/api/settings?x=1'],
    ['get', '/api/moodle/status?url=https://example.com'],
    ['post', '/api/moodle/sync?force=1'],
  ] as const)('%s %s → 400', async (method, path) => {
    await expect400(path, method)
  })
})

describe('DELETE /api/subjects/:id — opciones', () => {
  it('into sin tasks=merge → 400 y la materia NO se borra', async () => {
    await expect400('/api/subjects/web?into=bd', 'delete')
    expect((await request(app).get('/api/subjects/web')).status).toBe(200)
  })

  it('tasks=merge sin into, o con un into raro → 400', async () => {
    await expect400('/api/subjects/ing?tasks=merge', 'delete')
    await expect400(`/api/subjects/ing?tasks=merge&into=${encodeURIComponent('bd;drop')}`, 'delete')
    expect((await request(app).get('/api/subjects/ing')).status).toBe(200)
  })

  it('una opción desconocida o repetida → 400', async () => {
    await expect400('/api/subjects/ing?tasks=borrar', 'delete')
    await expect400('/api/subjects/ing?tasks=unassign&tasks=merge', 'delete')
    await expect400('/api/subjects/ing?force=true', 'delete')
  })

  it('las opciones válidas siguen funcionando', async () => {
    expect((await request(app).delete('/api/subjects/ing?tasks=merge&into=web')).status).toBe(204)
    expect((await request(app).delete('/api/subjects/bd?tasks=unassign')).status).toBe(204)
  })
})
