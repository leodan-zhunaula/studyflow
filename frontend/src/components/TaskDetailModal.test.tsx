// @vitest-environment jsdom

import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Subject, Task } from '../types'
import { TaskDetailModal } from './TaskDetailModal'

afterEach(cleanup)

const subjects: Subject[] = [{ id: 'bd', name: 'Bases de Datos', color: 'emerald' }]
const base: Task = {
  id: 't1',
  title: 'Entrega del diagrama',
  description: 'Línea uno\nLínea dos con un enlace https://moodle.test/mod/assign/view.php?id=7',
  subjectId: 'bd',
  priority: 'high',
  dueDate: '2099-11-05',
  dueTime: null,
  completed: false,
  source: 'manual',
  linkedToMoodle: false,
  moodleUpdatedAt: null,
  externalUrl: null,
  createdAt: '2026-10-28T10:00:00.000Z',
  updatedAt: '2026-10-29T12:30:00.000Z',
}

function renderModal(task: Task = base) {
  const onClose = vi.fn()
  const onEdit = vi.fn()
  render(<TaskDetailModal task={task} subjects={subjects} onClose={onClose} onEdit={onEdit} />)
  return { onClose, onEdit }
}

describe('TaskDetailModal', () => {
  it('muestra título, materia, prioridad, fecha y la descripción COMPLETA', () => {
    renderModal()
    const dialog = screen.getByRole('dialog')

    expect(screen.getByRole('heading').textContent).toBe('Entrega del diagrama')
    // La materia sale en la cabecera y en la columna de datos.
    expect(within(dialog).getAllByText('Bases de Datos').length).toBeGreaterThanOrEqual(1)
    expect(dialog.textContent).toMatch(/prioridad alta/i)
    expect(dialog.textContent).toMatch(/5 de noviembre de 2099/)
    // Las dos líneas de la descripción, con su salto, sin recortar.
    expect(dialog.textContent).toContain('Línea uno')
    expect(dialog.textContent).toContain('https://moodle.test/mod/assign/view.php?id=7')
    expect(screen.getByText(/Línea uno/).className).toContain('whitespace-pre-wrap')
  })

  it('muestra la hora si la tarea tiene una y «Fin del día» si no', () => {
    const { unmount } = render(<TaskDetailModal task={{ ...base, dueTime: '21:00' }} subjects={subjects} onClose={vi.fn()} onEdit={vi.fn()} />)
    expect(screen.getByRole('dialog').textContent).toContain('21:00')
    unmount()
    renderModal({ ...base, dueTime: null })
    expect(screen.getByRole('dialog').textContent).toMatch(/fin del día \(23:59\)/i)
  })

  it('una tarea sin materia muestra «Sin materia»', () => {
    renderModal({ ...base, subjectId: null })
    expect(screen.getByRole('dialog').textContent).toContain('Sin materia')
  })

  it('sin descripción ni fecha lo dice en lugar de dejar huecos vacíos', () => {
    renderModal({ ...base, description: '', dueDate: null })
    const dialog = screen.getByRole('dialog')
    expect(dialog.textContent).toMatch(/sin descripción/i)
    expect(dialog.textContent).toMatch(/sin fecha límite/i)
  })

  it.each([
    ['pendiente', { dueDate: '2099-11-05' }, /pendiente/i],
    ['vencida', { dueDate: '2000-01-01' }, /vencida/i],
    ['completada', { dueDate: '2000-01-01', completed: true }, /completada/i],
  ])('indica el estado: %s', (_name, overrides, expected) => {
    renderModal({ ...base, ...overrides })
    expect(screen.getByRole('dialog').textContent).toMatch(expected)
  })

  it('"Editar" avisa con la tarea y "Cerrar" cierra', async () => {
    const { onEdit, onClose } = renderModal()
    await userEvent.click(screen.getByRole('button', { name: 'Editar' }))
    expect(onEdit).toHaveBeenCalledWith(base)

    await userEvent.click(screen.getByRole('button', { name: 'Cerrar' }))
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('se cierra con Escape (comportamiento heredado de Modal)', async () => {
    const { onClose } = renderModal()
    await userEvent.keyboard('{Escape}')
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})
