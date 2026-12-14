import { afterEach, describe, expect, it, vi } from 'vitest'

// Regresión de la auditoría A-06: sin configurar nada, el frontend debe hablar con
// el backend real; los mocks solo se activan con VITE_USE_MOCKS=true explícito.
async function loadMode(): Promise<boolean> {
  vi.resetModules()
  return (await import('./mode')).USE_MOCKS
}

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('USE_MOCKS', () => {
  it('por defecto usa el backend real', async () => {
    vi.stubEnv('VITE_USE_MOCKS', undefined)
    expect(await loadMode()).toBe(false)
  })

  it('con VITE_USE_MOCKS=false usa el backend real', async () => {
    vi.stubEnv('VITE_USE_MOCKS', 'false')
    expect(await loadMode()).toBe(false)
  })

  it('solo con VITE_USE_MOCKS=true usa los datos simulados', async () => {
    vi.stubEnv('VITE_USE_MOCKS', 'true')
    expect(await loadMode()).toBe(true)
  })
})
