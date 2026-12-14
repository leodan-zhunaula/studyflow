// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { SyncSummary } from '../api/moodle'
import { err, ok } from '../utils/result'

vi.mock('../api/moodle', () => ({ syncMoodle: vi.fn() }))
import { syncMoodle } from '../api/moodle'
import { describeSync, useMoodleSync } from './useMoodleSync'

const summary = (over: Partial<SyncSummary> = {}): SyncSummary => ({
  processed: 24, created: 0, updated: 0, skipped: 24, dismissed: 0, archived: 0, restored: 0, incomplete: 0, subjectsCreated: 0,
  review: { missing: 0, duplicate: 0, changed: 0, subject: 0, returned: 0 }, duplicatesDiscarded: 0, ...over,
})

beforeEach(() => vi.resetAllMocks())

describe('describeSync', () => {
  it('sin novedades', () => {
    expect(describeSync(summary())).toBe('Sincronización completa: sin novedades.')
  })

  it('nuevas, actualizadas y por revisar', () => {
    const text = describeSync(summary({ created: 3, updated: 1, review: { missing: 1, duplicate: 1, changed: 0, subject: 0, returned: 1 } }))
    expect(text).toBe('Sincronización completa: 3 nuevas, 1 actualizada, 3 por revisar.')
  })
})

describe('useMoodleSync', () => {
  it('sincroniza, anuncia el resultado y vuelve a leer todo', async () => {
    vi.mocked(syncMoodle).mockResolvedValue(ok(summary({ created: 2 })))
    const onDone = vi.fn(async () => undefined)
    const { result } = renderHook(() => useMoodleSync(onDone))
    await act(async () => result.current.sync())
    expect(result.current.announcement).toContain('2 nuevas')
    expect(result.current.error).toBe('')
    expect(result.current.syncing).toBe(false)
    expect(result.current.version).toBe(1)
    expect(onDone).toHaveBeenCalledTimes(1)
  })

  it.each([
    [429, 'Demasiadas descargas. Espera un minuto.'],
    [503, 'Moodle no está configurado.'],
    [504, 'Moodle tardó demasiado.'],
    [502, 'Moodle no respondió.'],
  ])('un %s muestra el mensaje del backend y también vuelve a leer el estado', async (status, message) => {
    vi.mocked(syncMoodle).mockResolvedValue(err({ status, message }))
    const onDone = vi.fn(async () => undefined)
    const { result } = renderHook(() => useMoodleSync(onDone))
    await act(async () => result.current.sync())
    expect(result.current.error).toBe(message)
    expect(result.current.announcement).toBe('')
    expect(onDone).toHaveBeenCalledTimes(1) // el último error cambió en el servidor
    expect(result.current.version).toBe(1)
  })

  it('un segundo clic mientras sincroniza no lanza otra descarga', async () => {
    let finish: (v: ReturnType<typeof ok<SyncSummary>>) => void = () => {}
    vi.mocked(syncMoodle).mockReturnValue(new Promise((resolve) => (finish = resolve)))
    const { result } = renderHook(() => useMoodleSync(async () => undefined))
    let first: Promise<void> = Promise.resolve()
    act(() => {
      first = result.current.sync()
    })
    expect(result.current.syncing).toBe(true)
    await act(async () => result.current.sync())
    expect(vi.mocked(syncMoodle)).toHaveBeenCalledTimes(1)
    await act(async () => {
      finish(ok(summary()))
      await first
    })
    expect(result.current.syncing).toBe(false)
  })

  it('un nuevo intento limpia el error anterior', async () => {
    vi.mocked(syncMoodle).mockResolvedValueOnce(err({ status: 502, message: 'Falló.' })).mockResolvedValueOnce(ok(summary()))
    const { result } = renderHook(() => useMoodleSync(async () => undefined))
    await act(async () => result.current.sync())
    expect(result.current.error).toBe('Falló.')
    await act(async () => result.current.sync())
    expect(result.current.error).toBe('')
    expect(result.current.version).toBe(2)
  })
})
