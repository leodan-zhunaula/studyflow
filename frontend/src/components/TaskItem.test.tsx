// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Subject, Task } from '../types'
import { DEFAULT_SETTINGS } from '../settings/types'
import { SettingsContext } from '../settings/SettingsContext'
import { TaskItem } from './TaskItem'

afterEach(cleanup)

const subjects: Subject[] = [{ id: 'bd', name: 'Bases de Datos', color: 'emerald' }]
const task: Task = {
  id: 't1',
  title: 'Entrega del diagrama',
  description: 'Una descripción larga',
  subjectId: 'bd',
  priority: 'medium',
  dueDate: '2026-11-05',
  dueTime: null,
  completed: false,
  source: 'manual',
  linkedToMoodle: false,
  moodleUpdatedAt: null,
  externalUrl: null,
  createdAt: '2026-10-28T10:00:00.000Z',
  updatedAt: '2026-10-28T10:00:00.000Z',
}

function renderItem() {
  const handlers = { onToggle: vi.fn(), onEdit: vi.fn(), onDelete: vi.fn(), onOpen: vi.fn() }
  render(
    <ul>
      <TaskItem task={task} subjects={subjects} {...handlers} />
    </ul>,
  )
  return handlers
}

describe('TaskItem — materia, hora y vencimiento', () => {
  function renderWith(overrides: Partial<Task>) {
    render(
      <ul>
        <TaskItem task={{ ...task, ...overrides }} subjects={subjects} onToggle={vi.fn()} onEdit={vi.fn()} onDelete={vi.fn()} onOpen={vi.fn()} />
      </ul>,
    )
  }

  it('una tarea sin materia muestra «Sin materia»', () => {
    renderWith({ subjectId: null })
    expect(screen.getByText('Sin materia')).toBeTruthy()
    expect(screen.queryByText('Bases de Datos')).toBeNull()
  })

  it('una tarea sin fecha muestra «Sin fecha»', () => {
    renderWith({ dueDate: null })
    expect(screen.getByText('Sin fecha')).toBeTruthy()
  })

  it('muestra la hora solo si la tarea tiene una', () => {
    renderWith({ dueDate: '2099-11-05', dueTime: '21:00' })
    expect(screen.getByText(/21:00/)).toBeTruthy()
  })

  it('con el ajuste de 12 horas muestra la hora en 12 h', () => {
    render(
      <SettingsContext.Provider value={{ settings: { ...DEFAULT_SETTINGS, timeFormat: '12h' }, loading: false, error: '', update: vi.fn() }}>
        <ul>
          <TaskItem task={{ ...task, dueDate: '2099-11-05', dueTime: '21:00' }} subjects={subjects} onToggle={vi.fn()} onEdit={vi.fn()} onDelete={vi.fn()} onOpen={vi.fn()} />
        </ul>
      </SettingsContext.Provider>,
    )
    expect(screen.getByText(/9:00 PM/)).toBeTruthy()
  })

  it('sin hora no inventa una (ni 23:59)', () => {
    renderWith({ dueDate: '2099-11-05', dueTime: null })
    expect(screen.queryByText(/23:59/)).toBeNull()
  })

  it('una tarea con fecha pasada se marca como vencida', () => {
    renderWith({ dueDate: '2000-01-01' })
    expect(screen.getByText(/vencida/i)).toBeTruthy()
  })
})

describe('TaskItem — abrir el detalle', () => {
  it('al hacer clic en la tarjeta (por ejemplo en la descripción) abre el detalle', async () => {
    const { onOpen } = renderItem()
    await userEvent.click(screen.getByText('Una descripción larga'))
    expect(onOpen).toHaveBeenCalledTimes(1)
    expect(onOpen).toHaveBeenCalledWith(task)
  })

  it('al hacer clic en el título abre el detalle UNA sola vez (sin doble disparo)', async () => {
    const { onOpen } = renderItem()
    await userEvent.click(screen.getByRole('button', { name: task.title }))
    expect(onOpen).toHaveBeenCalledTimes(1)
  })

  it('con el teclado: el título recibe foco y Intro abre el detalle', async () => {
    const { onOpen } = renderItem()
    await userEvent.tab() // 1.º: la casilla
    await userEvent.tab() // 2.º: el título
    expect(document.activeElement).toBe(screen.getByRole('button', { name: task.title }))
    await userEvent.keyboard('{Enter}')
    expect(onOpen).toHaveBeenCalledTimes(1)
  })

  it('completar, editar y eliminar NO abren el detalle', async () => {
    const { onOpen, onToggle, onEdit, onDelete } = renderItem()

    await userEvent.click(screen.getByRole('button', { name: /completar/i }))
    await userEvent.click(screen.getByRole('button', { name: /editar/i }))
    await userEvent.click(screen.getByRole('button', { name: /eliminar/i }))

    expect(onToggle).toHaveBeenCalledWith('t1')
    expect(onEdit).toHaveBeenCalledWith(task)
    expect(onDelete).toHaveBeenCalledWith('t1')
    expect(onOpen).not.toHaveBeenCalled()
  })
})
