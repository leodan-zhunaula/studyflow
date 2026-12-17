// Los 404 no repiten el id que pidió el cliente (petición del frontend, 2026-12-15): el texto
// se muestra tal cual en pantalla y un id interno no le sirve a la persona.
import request from 'supertest'
import { describe, expect, it } from 'vitest'
import { createApp } from './app.js'

const ID = 'zzz-no-existe-123'

describe('404 sin id interno en el mensaje', () => {
  const app = createApp()
  it.each([
    ['get', `/api/tasks/${ID}`, undefined],
    ['put', `/api/tasks/${ID}`, { title: 'x' }],
    ['delete', `/api/tasks/${ID}`, undefined],
    ['put', `/api/subjects/${ID}`, { name: 'x' }],
    ['delete', `/api/subjects/${ID}`, undefined],
    ['post', `/api/review/${ID}/resolve`, { action: 'keep' }],
  ] as const)('%s %s', async (method, url, body) => {
    const res = await (body ? request(app)[method](url).send(body) : request(app)[method](url))
    expect(res.status).toBe(404)
    expect(res.body.error).toBeTruthy()
    expect(JSON.stringify(res.body)).not.toContain(ID)
  })
})
