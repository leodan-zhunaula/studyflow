// Pruebas del límite de descargas de Moodle por cuenta (protección de rutas).
import request from 'supertest'
import { describe, expect, it, vi } from 'vitest'
import { createApp } from '../app.js'
import { createInMemoryRepositories } from '../repositories/index.js'

const ICS = 'BEGIN:VCALENDAR\r\nVERSION:2.0\r\nEND:VCALENDAR'

function appWith(now: () => number, fetcher = vi.fn(async () => ICS)) {
  const app = createApp(createInMemoryRepositories(), {
    moodleIcalUrl: 'https://aulavirtual.ejemplo.edu/calendar/export_execute.php?userid=1&authtoken=abc',
    moodleFetcher: fetcher,
    moodleRateLimit: { max: 3, windowMs: 60_000, now },
  })
  return { app, fetcher }
}

describe('límite de descargas de Moodle por cuenta', () => {
  it('pasado el tope responde 429 con Retry-After y NO descarga', async () => {
    const { app, fetcher } = appWith(() => 1_000)
    for (let i = 0; i < 3; i++) {
      expect((await request(app).post('/api/moodle/sync')).status).toBe(200)
    }
    const blocked = await request(app).post('/api/moodle/connection/test')
    expect(blocked.status).toBe(429)
    expect(blocked.headers['retry-after']).toBe('60')
    expect(typeof blocked.body.error).toBe('string')
    expect(fetcher).toHaveBeenCalledTimes(3)
  })

  it('guardar, probar y sincronizar comparten el mismo contador', async () => {
    const { app } = appWith(() => 0)
    const url = 'https://aulavirtual.ejemplo.edu/calendar/export_execute.php?userid=1&authtoken=abc'
    expect((await request(app).post('/api/moodle/sync')).status).toBe(200)
    expect((await request(app).post('/api/moodle/connection/test')).status).toBe(200)
    expect((await request(app).put('/api/moodle/connection').send({ url })).status).not.toBe(429)
    expect((await request(app).post('/api/moodle/sync')).status).toBe(429)
  })

  it('al terminar la ventana se vuelve a permitir', async () => {
    let clock = 0
    const { app } = appWith(() => clock)
    for (let i = 0; i < 3; i++) await request(app).post('/api/moodle/sync')
    expect((await request(app).post('/api/moodle/sync')).status).toBe(429)
    clock = 60_000
    expect((await request(app).post('/api/moodle/sync')).status).toBe(200)
  })

  it('leer el estado no cuenta para el límite', async () => {
    const { app } = appWith(() => 0)
    for (let i = 0; i < 10; i++) expect((await request(app).get('/api/moodle/status')).status).toBe(200)
    expect((await request(app).post('/api/moodle/sync')).status).toBe(200)
  })
})
