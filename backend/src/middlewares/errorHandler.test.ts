// =============================================================================
// errorHandler.test.ts — El manejador global de errores
// =============================================================================
import express from 'express'
import request from 'supertest'
import { describe, expect, it, vi } from 'vitest'
import { AppError, ConflictError, ValidationError } from '../errors/AppError.js'
import { errorHandler } from './errorHandler.js'

function appThatThrows(error: unknown) {
  const app = express()
  app.get('/boom', () => {
    throw error
  })
  app.use(errorHandler)
  return app
}

describe('errorHandler', () => {
  it('un AppError lanzado conserva su código HTTP, `code` y `field` (igual que sendResult)', async () => {
    const res = await request(appThatThrows(new ValidationError('Título inválido', 'title'))).get('/boom')
    expect(res.status).toBe(400)
    expect(res.body).toEqual({ error: 'Título inválido', code: 'VALIDATION', field: 'title' })
  })

  it('sin `code` ni `field` el cuerpo es solo { error }', async () => {
    const res = await request(appThatThrows(new ConflictError('Ya existe'))).get('/boom')
    expect(res.status).toBe(409)
    expect(res.body).toEqual({ error: 'Ya existe' })
  })

  it('un código y un campo propios se conservan', async () => {
    const res = await request(appThatThrows(new AppError('Nope', 422, 'CUSTOM', 'campo'))).get('/boom')
    expect(res.status).toBe(422)
    expect(res.body).toEqual({ error: 'Nope', code: 'CUSTOM', field: 'campo' })
  })

  it('un error inesperado responde 500 genérico y nunca filtra el detalle', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const res = await request(appThatThrows(new Error('password=secreto SELECT * FROM users'))).get('/boom')
    expect(res.status).toBe(500)
    expect(JSON.stringify(res.body)).not.toMatch(/secreto|SELECT/)
    spy.mockRestore()
  })
})
