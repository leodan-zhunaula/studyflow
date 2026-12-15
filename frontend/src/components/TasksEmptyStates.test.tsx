// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { FirstUseState, NoResultsState } from './TasksEmptyStates'

afterEach(cleanup)

describe('FirstUseState (pantalla 48)', () => {
  it('invita a crear la primera tarea o a conectar Moodle', async () => {
    const onCreate = vi.fn()
    const onConnectMoodle = vi.fn()
    render(<FirstUseState onCreate={onCreate} onConnectMoodle={onConnectMoodle} disabled={false} />)
    expect(screen.getByRole('heading', { name: 'Aún no tienes tareas' })).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: 'Nueva tarea' }))
    await userEvent.click(screen.getByRole('button', { name: 'Conectar Moodle' }))
    expect(onCreate).toHaveBeenCalled()
    expect(onConnectMoodle).toHaveBeenCalled()
  })

  it('sin conexión no se puede crear', () => {
    render(<FirstUseState onCreate={vi.fn()} onConnectMoodle={vi.fn()} disabled />)
    expect((screen.getByRole('button', { name: 'Nueva tarea' }) as HTMLButtonElement).disabled).toBe(true)
  })
})

describe('NoResultsState (pantalla 49)', () => {
  it('nombra lo buscado y limpia búsqueda y filtros', async () => {
    const onClear = vi.fn()
    render(<NoResultsState query="  parcial física " onClear={onClear} />)
    expect(screen.getByRole('heading', { name: 'Sin resultados para «parcial física»' })).toBeTruthy()
    // NO debe decir que no hay tareas pendientes: las hay, solo no coinciden.
    expect(screen.queryByText(/No tienes tareas pendientes/)).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Limpiar búsqueda y filtros' }))
    expect(onClear).toHaveBeenCalled()
  })

  it('con filtros pero sin texto, lo dice sin comillas vacías', () => {
    render(<NoResultsState query="" onClear={vi.fn()} />)
    expect(screen.getByRole('heading', { name: 'Sin resultados con estos filtros' })).toBeTruthy()
  })
})
