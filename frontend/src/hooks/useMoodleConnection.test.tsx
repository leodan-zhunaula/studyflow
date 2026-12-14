// @vitest-environment jsdom
import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { MoodleConnection } from '../settings/types'
import { err, ok } from '../utils/result'

vi.mock('../api/moodleConnection', () => ({
  getMoodleConnection: vi.fn(),
  saveMoodleUrl: vi.fn(),
  testMoodleConnection: vi.fn(),
  disconnectMoodle: vi.fn(),
}))
import { disconnectMoodle, getMoodleConnection, saveMoodleUrl } from '../api/moodleConnection'
import { useMoodleConnection } from './useMoodleConnection'

const empty: MoodleConnection = { configured: false, domain: null, lastSyncAt: null, lastSyncEvents: null, lastError: null, lastSyncSummary: null, reviewCount: 0, reviewCounts: { missing: 0, duplicate: 0, changed: 0, subject: 0 } }
const connected: MoodleConnection = { ...empty, configured: true, domain: 'aula.test', lastSyncEvents: 24 }

beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(getMoodleConnection).mockResolvedValue(ok(empty))
})

describe('useMoodleConnection', () => {
  it('carga el estado y no contiene ninguna URL', async () => {
    const { result } = renderHook(() => useMoodleConnection())
    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.connection).toEqual(empty)
    expect(Object.keys(result.current.connection ?? {})).not.toContain('url')
  })

  it('guardar una URL válida actualiza el estado a «configurada»', async () => {
    vi.mocked(saveMoodleUrl).mockResolvedValue(ok(connected))
    const { result } = renderHook(() => useMoodleConnection())
    await waitFor(() => expect(result.current.loading).toBe(false))
    await act(async () => void (await result.current.save('https://aula.test/x.ics')))
    expect(result.current.connection?.configured).toBe(true)
    expect(result.current.connection?.domain).toBe('aula.test')
  })

  it('si el backend rechaza la URL, el estado anterior se conserva', async () => {
    vi.mocked(getMoodleConnection).mockResolvedValue(ok(connected))
    vi.mocked(saveMoodleUrl).mockResolvedValue(err({ status: 400, message: 'URL no válida.' }))
    const { result } = renderHook(() => useMoodleConnection())
    await waitFor(() => expect(result.current.loading).toBe(false))
    let outcome: unknown
    await act(async () => {
      outcome = await result.current.save('mala')
    })
    expect(outcome).toMatchObject({ ok: false })
    expect(result.current.connection).toEqual(connected)
  })

  it('desconectar vuelve a leer el estado («sin configurar»)', async () => {
    vi.mocked(getMoodleConnection).mockResolvedValueOnce(ok(connected)).mockResolvedValue(ok(empty))
    vi.mocked(disconnectMoodle).mockResolvedValue(ok(undefined))
    const { result } = renderHook(() => useMoodleConnection())
    await waitFor(() => expect(result.current.connection?.configured).toBe(true))
    await act(async () => void (await result.current.disconnect()))
    expect(result.current.connection?.configured).toBe(false)
  })

  it('refresh vuelve a leer el estado tras una sincronización (auditoría A-07)', async () => {
    const synced: MoodleConnection = { ...connected, lastSyncAt: '2026-12-13T14:00:00.000Z', lastSyncEvents: 4 }
    vi.mocked(getMoodleConnection).mockResolvedValueOnce(ok(connected)).mockResolvedValue(ok(synced))
    const { result } = renderHook(() => useMoodleConnection())
    await waitFor(() => expect(result.current.connection?.lastSyncEvents).toBe(24))
    await act(async () => void (await result.current.refresh()))
    expect(result.current.connection).toEqual(synced)
  })

  it('si desconectar falla, el estado no cambia', async () => {
    vi.mocked(getMoodleConnection).mockResolvedValue(ok(connected))
    vi.mocked(disconnectMoodle).mockResolvedValue(err({ status: 500, message: 'Falló.' }))
    const { result } = renderHook(() => useMoodleConnection())
    await waitFor(() => expect(result.current.loading).toBe(false))
    await act(async () => void (await result.current.disconnect()))
    expect(result.current.connection?.configured).toBe(true)
  })
})
