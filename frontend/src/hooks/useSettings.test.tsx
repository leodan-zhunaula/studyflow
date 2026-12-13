// @vitest-environment jsdom
import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_SETTINGS } from '../settings/types'
import { err, ok } from '../utils/result'

vi.mock('../api/settings', () => ({ getSettings: vi.fn(), updateSettings: vi.fn() }))
import { getSettings, updateSettings } from '../api/settings'
import { useSettings } from './useSettings'

const get = vi.mocked(getSettings)
const put = vi.mocked(updateSettings)

beforeEach(() => {
  vi.resetAllMocks()
  get.mockResolvedValue(ok(DEFAULT_SETTINGS))
})

describe('useSettings', () => {
  it('carga los ajustes al montar', async () => {
    get.mockResolvedValue(ok({ ...DEFAULT_SETTINGS, timeFormat: '12h' }))
    const { result } = renderHook(() => useSettings())
    expect(result.current.loading).toBe(true)
    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.settings.timeFormat).toBe('12h')
  })

  it('mientras carga usa los valores de fábrica, y si falla lo informa', async () => {
    get.mockResolvedValue(err({ status: 0, message: 'Sin conexión.' }))
    const { result } = renderHook(() => useSettings())
    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.settings).toEqual(DEFAULT_SETTINGS)
    expect(result.current.error).toBe('Sin conexión.')
  })

  it('update envía SOLO el campo que cambió y toma lo que devuelve el servidor', async () => {
    put.mockResolvedValue(ok({ ...DEFAULT_SETTINGS, syncOnOpen: false }))
    const { result } = renderHook(() => useSettings())
    await waitFor(() => expect(result.current.loading).toBe(false))
    await act(async () => {
      await result.current.update({ syncOnOpen: false })
    })
    expect(put).toHaveBeenCalledWith({ syncOnOpen: false })
    expect(result.current.settings.syncOnOpen).toBe(false)
  })

  it('actualiza la pantalla al instante, sin esperar al servidor (optimista)', async () => {
    let finish: (v: ReturnType<typeof ok<typeof DEFAULT_SETTINGS>>) => void = () => {}
    put.mockReturnValue(new Promise((resolve) => (finish = resolve)))
    const { result } = renderHook(() => useSettings())
    await waitFor(() => expect(result.current.loading).toBe(false))
    let pending: Promise<unknown> = Promise.resolve()
    act(() => {
      pending = result.current.update({ syncAlerts: false })
    })
    expect(result.current.settings.syncAlerts).toBe(false) // ya se ve
    await act(async () => {
      finish(ok({ ...DEFAULT_SETTINGS, syncAlerts: false }))
      await pending
    })
    expect(result.current.settings.syncAlerts).toBe(false)
  })

  it('si el servidor rechaza el cambio, VUELVE al valor anterior y muestra su mensaje', async () => {
    put.mockResolvedValue(err({ status: 400, message: 'Indica al menos 3 días.' }))
    const { result } = renderHook(() => useSettings())
    await waitFor(() => expect(result.current.loading).toBe(false))
    let outcome: unknown
    await act(async () => {
      outcome = await result.current.update({ autoPriority: true })
    })
    expect(outcome).toMatchObject({ ok: false })
    expect(result.current.settings.autoPriority).toBe(false) // rollback
    expect(result.current.error).toBe('Indica al menos 3 días.')
  })

  it('un guardado correcto limpia el error anterior', async () => {
    put.mockResolvedValueOnce(err({ status: 500, message: 'Falló.' })).mockResolvedValueOnce(ok({ ...DEFAULT_SETTINGS, syncOnOpen: false }))
    const { result } = renderHook(() => useSettings())
    await waitFor(() => expect(result.current.loading).toBe(false))
    await act(async () => void (await result.current.update({ syncOnOpen: false })))
    expect(result.current.error).toBe('Falló.')
    await act(async () => void (await result.current.update({ syncOnOpen: false })))
    expect(result.current.error).toBe('')
  })
})
