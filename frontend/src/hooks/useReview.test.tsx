// @vitest-environment jsdom
import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ReviewItem } from '../api/review'
import type { Task } from '../types'
import { err, ok } from '../utils/result'

vi.mock('../api/review', () => ({ getReviewItems: vi.fn(), resolveReviewItem: vi.fn() }))
vi.mock('../api/tasks', () => ({ getTask: vi.fn() }))
import { getReviewItems, resolveReviewItem } from '../api/review'
import { getTask } from '../api/tasks'
import { useReview } from './useReview'

const task = (id: string, over: Partial<Task> = {}): Task => ({
  id, title: `Tarea ${id}`, description: '', subjectId: null, priority: 'medium', dueDate: null, dueTime: null, completed: false, source: 'moodle',
  linkedToMoodle: true, moodleUpdatedAt: null, externalUrl: null, createdAt: '', updatedAt: '', ...over,
})
const review = (id: string, over: Partial<ReviewItem> = {}): ReviewItem => ({
  id, type: 'missing', taskId: 't1', otherTaskId: null, subjectId: null, similarSubjectId: null, courseCode: null, importedTaskCount: null,
  similarity: null, changes: null, createdAt: '2026-12-12T20:58:00.000Z', keptAt: null, autoDeleteAt: null, ...over,
})

beforeEach(() => {
  vi.resetAllMocks()
})

describe('useReview', () => {
  it('carga los avisos al montar', async () => {
    vi.mocked(getReviewItems).mockResolvedValue(ok([review('r1')]))
    vi.mocked(getTask).mockResolvedValue(ok(task('t1')))
    const { result } = renderHook(() => useReview({ tasks: [] }))
    expect(result.current.loading).toBe(true)
    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.items.map((i) => i.id)).toEqual(['r1'])
  })

  it('pide con GET /tasks/:id solo las tareas que App no tiene (las ocultas por «ya no está»)', async () => {
    vi.mocked(getReviewItems).mockResolvedValue(ok([review('r1', { taskId: 'oculta' }), review('r2', { type: 'duplicate', taskId: 'visible', otherTaskId: 'otra-oculta' })]))
    vi.mocked(getTask).mockImplementation(async (id) => ok(task(id)))
    const { result } = renderHook(() => useReview({ tasks: [task('visible')] }))
    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(vi.mocked(getTask).mock.calls.map((c) => c[0]).sort()).toEqual(['oculta', 'otra-oculta'])
    expect(result.current.taskFor('oculta')?.id).toBe('oculta')
    expect(result.current.taskFor('visible')?.id).toBe('visible')
  })

  it('la versión de App manda sobre la pedida aparte', async () => {
    vi.mocked(getReviewItems).mockResolvedValue(ok([review('r1', { taskId: 't1' })]))
    const { result, rerender } = renderHook(({ tasks }) => useReview({ tasks }), { initialProps: { tasks: [] as Task[] } })
    vi.mocked(getTask).mockResolvedValue(ok(task('t1', { title: 'Vieja' })))
    await result.current.reload()
    rerender({ tasks: [task('t1', { title: 'Nueva' })] })
    await waitFor(() => expect(result.current.taskFor('t1')?.title).toBe('Nueva'))
  })

  it('una tarea que se oculta DESPUÉS de montar (sincronización) se pide aparte al recargar', async () => {
    // Montaje: sin avisos y con la tarea visible en la lista de App.
    vi.mocked(getReviewItems).mockResolvedValue(ok([]))
    const { result, rerender } = renderHook(({ tasks }) => useReview({ tasks }), { initialProps: { tasks: [task('t1')] } })
    await waitFor(() => expect(result.current.loading).toBe(false))
    // La sincronización marca la tarea «ya no está»: el backend la oculta de GET /tasks y llega un aviso.
    rerender({ tasks: [] })
    vi.mocked(getReviewItems).mockResolvedValue(ok([review('r1', { taskId: 't1' })]))
    vi.mocked(getTask).mockResolvedValue(ok(task('t1', { title: 'Oculta por el aviso' })))
    await act(async () => {
      await result.current.reload()
    })
    expect(vi.mocked(getTask)).toHaveBeenCalledWith('t1')
    expect(result.current.taskFor('t1')?.title).toBe('Oculta por el aviso')
  })

  it('un error de carga se informa', async () => {
    vi.mocked(getReviewItems).mockResolvedValue(err({ status: 0, message: 'Sin conexión.' }))
    const { result } = renderHook(() => useReview({ tasks: [] }))
    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.error).toBe('Sin conexión.')
    expect(result.current.items).toEqual([])
  })

  it('resolver quita el aviso y avisa a App para que recargue', async () => {
    vi.mocked(getReviewItems).mockResolvedValue(ok([review('r1'), review('r2')]))
    vi.mocked(getTask).mockResolvedValue(ok(task('t1')))
    vi.mocked(resolveReviewItem).mockResolvedValue(ok({ resolved: review('r1'), task: task('t1') }))
    const onResolved = vi.fn(async () => undefined)
    const { result } = renderHook(() => useReview({ tasks: [], onResolved }))
    await waitFor(() => expect(result.current.loading).toBe(false))
    await act(async () => void (await result.current.resolve(result.current.items[0], { action: 'keep' })))
    expect(vi.mocked(resolveReviewItem)).toHaveBeenCalledWith('r1', { action: 'keep' })
    expect(result.current.items.map((i) => i.id)).toEqual(['r2'])
    expect(onResolved).toHaveBeenCalledTimes(1)
    expect(result.current.busyId).toBeNull()
  })

  it('si el servidor falla, el aviso se queda y se devuelve el error', async () => {
    vi.mocked(getReviewItems).mockResolvedValue(ok([review('r1')]))
    vi.mocked(getTask).mockResolvedValue(ok(task('t1')))
    vi.mocked(resolveReviewItem).mockResolvedValue(err({ status: 500, message: 'Falló.' }))
    const onResolved = vi.fn(async () => undefined)
    const { result } = renderHook(() => useReview({ tasks: [], onResolved }))
    await waitFor(() => expect(result.current.loading).toBe(false))
    let outcome: unknown
    await act(async () => {
      outcome = await result.current.resolve(result.current.items[0], { action: 'discard' })
    })
    expect(outcome).toMatchObject({ ok: false, error: { status: 500 } })
    expect(result.current.items).toHaveLength(1)
    expect(onResolved).not.toHaveBeenCalled()
  })

  it.each([404, 409])('con %s (ya resuelto o inexistente) el aviso desaparece de la pantalla', async (status) => {
    vi.mocked(getReviewItems).mockResolvedValue(ok([review('r1')]))
    vi.mocked(getTask).mockResolvedValue(ok(task('t1')))
    vi.mocked(resolveReviewItem).mockResolvedValue(err({ status, message: 'Ya resuelto.' }))
    const { result } = renderHook(() => useReview({ tasks: [] }))
    await waitFor(() => expect(result.current.loading).toBe(false))
    await act(async () => void (await result.current.resolve(result.current.items[0], { action: 'keep' })))
    expect(result.current.items).toEqual([])
  })

  it('mientras resuelve marca el aviso como ocupado', async () => {
    vi.mocked(getReviewItems).mockResolvedValue(ok([review('r1')]))
    vi.mocked(getTask).mockResolvedValue(ok(task('t1')))
    let finish: (v: ReturnType<typeof ok<{ resolved: ReviewItem; task: null }>>) => void = () => {}
    vi.mocked(resolveReviewItem).mockReturnValue(new Promise((resolve) => (finish = resolve)))
    const { result } = renderHook(() => useReview({ tasks: [] }))
    await waitFor(() => expect(result.current.loading).toBe(false))
    let pending: Promise<unknown> = Promise.resolve()
    act(() => {
      pending = result.current.resolve(result.current.items[0], { action: 'keep' })
    })
    expect(result.current.busyId).toBe('r1')
    await act(async () => {
      finish(ok({ resolved: review('r1'), task: null }))
      await pending
    })
    expect(result.current.busyId).toBeNull()
  })
})
