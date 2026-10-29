// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Subject, Task } from '../types'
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
  completed: false,
  source: 'manual',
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
