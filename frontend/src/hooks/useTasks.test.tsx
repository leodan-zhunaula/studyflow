// @vitest-environment jsdom
import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Task } from '../types'
import { err, ok } from '../utils/result'

vi.mock('../api/tasks', () => ({ getTasks: vi.fn(), updateTask: vi.fn(), toggleTask: vi.fn(), deleteTask: vi.fn(), createTask: vi.fn() }))
import * as tasksApi from '../api/tasks'
import { useTasks } from './useTasks'

const task = (id: string): Task => ({
  id, title: id, description: '', subjectId: null, priority: 'medium', dueDate: null, dueTime: null, completed: false, source: 'manual',
  linkedToMoodle: false, moodleUpdatedAt: null, externalUrl: null, createdAt: '', updatedAt: '',
})
const values = { title: 'x', description: '', subjectId: null, priority: 'medium' as const, dueDate: null, dueTime: null }

beforeEach(() => vi.resetAllMocks())

describe('useTasks — tarea borrada desde otro lugar (404)', () => {
  it('al editar una tarea inexistente se recarga la lista y se conserva el mensaje', async () => {
    vi.mocked(tasksApi.getTasks).mockResolvedValueOnce(ok([task('a'), task('b')]))
    const { result } = renderHook(() => useTasks())
    await waitFor(() => expect(result.current.tasks).toHaveLength(2))

    vi.mocked(tasksApi.updateTask).mockResolvedValue(err({ status: 404, message: 'No se encontró la tarea. Puede que se haya borrado desde otro lugar.' }))
    vi.mocked(tasksApi.getTasks).mockResolvedValue(ok([task('b')])) // la «a» ya no existe en el servidor
    await act(async () => {
      await result.current.updateTask('a', values)
    })
    await waitFor(() => expect(result.current.tasks.map((t) => t.id)).toEqual(['b']))
    expect(result.current.error).toContain('Puede que se haya borrado')
  })

  it('un error que no es 404 NO recarga la lista', async () => {
    vi.mocked(tasksApi.getTasks).mockResolvedValue(ok([task('a')]))
    const { result } = renderHook(() => useTasks())
    await waitFor(() => expect(result.current.tasks).toHaveLength(1))
    vi.mocked(tasksApi.updateTask).mockResolvedValue(err({ status: 400, message: 'Título obligatorio' }))
    await act(async () => {
      await result.current.updateTask('a', values)
    })
    expect(vi.mocked(tasksApi.getTasks)).toHaveBeenCalledTimes(1)
    expect(result.current.error).toBe('Título obligatorio')
  })
})
