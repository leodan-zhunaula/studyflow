// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../api/health', () => ({ checkServerHealth: vi.fn() }))
import { checkServerHealth } from '../api/health'
import { SERVER_UNREACHABLE_EVENT } from '../api/client'
import { useServerStatus } from './useServerStatus'

const health = vi.mocked(checkServerHealth)

beforeEach(() => {
  health.mockReset()
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('useServerStatus', () => {
  it('empieza en «no sabemos» (null) y pasa a conectado', async () => {
    health.mockResolvedValue(true)
    const now = new Date('2026-12-14T18:40:00')
    const { result } = renderHook(() => useServerStatus({ now: () => now }))
    expect(result.current.online).toBeNull()
    await waitFor(() => expect(result.current.online).toBe(true))
    expect(result.current.lastOnlineAt).toEqual(now)
  })

  it('sin conexión: online false y conserva la hora de la última conexión buena', async () => {
    health.mockResolvedValueOnce(true).mockResolvedValue(false)
    const { result } = renderHook(() => useServerStatus())
    await waitFor(() => expect(result.current.online).toBe(true))
    const lastOk = result.current.lastOnlineAt
    await act(async () => void (await result.current.retry()))
    expect(result.current.online).toBe(false)
    expect(result.current.lastOnlineAt).toBe(lastOk)
  })

  it('al reconectar llama a onReconnect una sola vez', async () => {
    health.mockResolvedValueOnce(false).mockResolvedValue(true)
    const onReconnect = vi.fn()
    const { result } = renderHook(() => useServerStatus({ onReconnect }))
    await waitFor(() => expect(result.current.online).toBe(false))
    expect(onReconnect).not.toHaveBeenCalled()
    await act(async () => void (await result.current.retry()))
    expect(result.current.online).toBe(true)
    await act(async () => void (await result.current.retry()))
    expect(onReconnect).toHaveBeenCalledTimes(1)
  })

  it('vuelve a comprobar cada intervalo y al recuperar la red', async () => {
    vi.useFakeTimers()
    health.mockResolvedValue(true)
    renderHook(() => useServerStatus({ intervalMs: 1_000 }))
    await act(async () => {})
    expect(health).toHaveBeenCalledTimes(1)
    await act(async () => void vi.advanceTimersByTime(1_000))
    expect(health).toHaveBeenCalledTimes(2)
    await act(async () => void window.dispatchEvent(new Event('online')))
    expect(health).toHaveBeenCalledTimes(3)
  })

  it('al desmontar deja de comprobar', async () => {
    vi.useFakeTimers()
    health.mockResolvedValue(true)
    const { unmount } = renderHook(() => useServerStatus({ intervalMs: 1_000 }))
    await act(async () => {})
    unmount()
    await act(async () => void vi.advanceTimersByTime(5_000))
    expect(health).toHaveBeenCalledTimes(1)
  })

  it('si una petición falla por red, comprueba al momento (sin esperar al sondeo de 30 s)', async () => {
    health.mockResolvedValueOnce(true).mockResolvedValue(false)
    const { result } = renderHook(() => useServerStatus({ intervalMs: 60_000 }))
    await waitFor(() => expect(result.current.online).toBe(true))
    act(() => {
      window.dispatchEvent(new Event(SERVER_UNREACHABLE_EVENT))
    })
    await waitFor(() => expect(result.current.online).toBe(false))
  })
})
