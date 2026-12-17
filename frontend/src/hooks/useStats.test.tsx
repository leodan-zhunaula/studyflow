// @vitest-environment jsdom
import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as statsApi from '../api/stats'
import type { Task } from '../types'
import { err, ok } from '../utils/result'
import { useStats } from './useStats'

afterEach(() => vi.restoreAllMocks())

const task = (id: string, completed = false) => ({ id, completed }) as Task

describe('useStats (CP-011)', () => {
  it('carga: empieza cargando y termina con los datos', async () => {
    vi.spyOn(statsApi, 'getStats').mockResolvedValue(ok({ completedTotal: 4, open: 2 }))
    const { result } = renderHook(() => useStats([task('a')]))
    expect(result.current.loading).toBe(true)
    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.stats).toEqual({ completedTotal: 4, open: 2 })
    expect(result.current.error).toBe('')
  })

  it('error: deja el mensaje y «reload» lo vuelve a intentar', async () => {
    const spy = vi.spyOn(statsApi, 'getStats').mockResolvedValueOnce(err({ message: 'caído', status: 500 } as never)).mockResolvedValue(ok({ completedTotal: 1, open: 0 }))
    const { result } = renderHook(() => useStats([]))
    await waitFor(() => expect(result.current.error).toBe('caído'))
    expect(result.current.stats).toBeNull()
    act(() => result.current.reload())
    await waitFor(() => expect(result.current.stats).toEqual({ completedTotal: 1, open: 0 }))
    expect(result.current.error).toBe('')
    expect(spy).toHaveBeenCalledTimes(2)
  })

  it('vuelve a pedir al completar una tarea, pero no al editar otra cosa', async () => {
    const spy = vi.spyOn(statsApi, 'getStats').mockResolvedValue(ok({ completedTotal: 0, open: 2 }))
    const { result, rerender } = renderHook(({ tasks }) => useStats(tasks), { initialProps: { tasks: [task('a'), task('b')] } })
    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(spy).toHaveBeenCalledTimes(1)
    rerender({ tasks: [{ ...task('a'), title: 'otro' } as Task, task('b')] }) // misma cuenta: no pide
    expect(spy).toHaveBeenCalledTimes(1)
    rerender({ tasks: [task('a', true), task('b')] }) // una completada más: pide
    await waitFor(() => expect(spy).toHaveBeenCalledTimes(2))
    rerender({ tasks: [task('b')] }) // una borrada: cambia el total, pide
    await waitFor(() => expect(spy).toHaveBeenCalledTimes(3))
  })

  it('una respuesta vieja que llega tarde no pisa a la nueva', async () => {
    let soltarVieja: (v: Awaited<ReturnType<typeof statsApi.getStats>>) => void = () => {}
    const vieja = new Promise<Awaited<ReturnType<typeof statsApi.getStats>>>((r) => (soltarVieja = r))
    vi.spyOn(statsApi, 'getStats').mockReturnValueOnce(vieja).mockResolvedValue(ok({ completedTotal: 9, open: 0 }))
    const { result, rerender } = renderHook(({ tasks }) => useStats(tasks), { initialProps: { tasks: [task('a')] } })
    rerender({ tasks: [task('a', true)] })
    await waitFor(() => expect(result.current.stats?.completedTotal).toBe(9))
    await act(async () => soltarVieja(ok({ completedTotal: 1, open: 1 })))
    expect(result.current.stats?.completedTotal).toBe(9)
  })
})
