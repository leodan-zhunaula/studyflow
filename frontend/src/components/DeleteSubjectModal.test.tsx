// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ApiResult } from '../api/client'
import type { Subject } from '../types'
import { err, ok } from '../utils/result'
import { DeleteSubjectModal, type ReassignTarget } from './DeleteSubjectModal'

afterEach(cleanup)

const ing: Subject = { id: 'ing', name: 'Ingeniería de Software', color: 'bg-indigo-500/20' }
const others: Subject[] = [
  { id: 'bd', name: 'Bases de Datos', color: 'bg-emerald-500/20' },
  { id: 'web', name: 'Desarrollo Web', color: 'bg-blue-500/20' },
]

type ConfirmFn = (target: ReassignTarget) => Promise<ApiResult<unknown>>

function renderModal(otherSubjects = others, onConfirm = vi.fn<ConfirmFn>(async () => ok(undefined))) {
  const onCancel = vi.fn()
  render(
    <DeleteSubjectModal subject={ing} taskCount={2} otherSubjects={otherSubjects} onCancel={onCancel} onConfirm={onConfirm} />,
  )
  return { onConfirm, onCancel }
}

const confirmButton = () => screen.getByRole('button', { name: /mover 2 tareas y borrar/i })

describe('DeleteSubjectModal', () => {
  it('avisa de que no se puede borrar y cuántas tareas tiene', () => {
    renderModal()
    expect(screen.getByRole('dialog').textContent).toMatch(/no se puede borrar/i)
    expect(screen.getByRole('heading').textContent).toContain('2 tareas')
  })

  it('por defecto propone mover a la primera materia existente', async () => {
    const { onConfirm } = renderModal()
    await userEvent.click(confirmButton())
    expect(onConfirm).toHaveBeenCalledWith({ type: 'existing', subjectId: 'bd' })
  })

  it('permite elegir otra materia existente', async () => {
    const { onConfirm } = renderModal()
    await userEvent.selectOptions(screen.getByLabelText('Materia de destino'), 'web')
    await userEvent.click(confirmButton())
    expect(onConfirm).toHaveBeenCalledWith({ type: 'existing', subjectId: 'web' })
  })

  it('crear una materia nueva exige un nombre', async () => {
    const { onConfirm } = renderModal()
    await userEvent.click(screen.getByLabelText(/crear una materia nueva/i))
    await userEvent.click(confirmButton())
    expect(onConfirm).not.toHaveBeenCalled()
    expect(screen.getByRole('alert').textContent).toMatch(/nombre/i)

    await userEvent.type(screen.getByLabelText('Nombre de la nueva materia'), '  Arquitectura  ')
    await userEvent.click(confirmButton())
    expect(onConfirm).toHaveBeenCalledWith({ type: 'new', name: 'Arquitectura' })
  })

  it('si no hay otras materias, solo ofrece crear una nueva', () => {
    renderModal([])
    expect((screen.getByLabelText(/mover a una materia existente/i) as HTMLInputElement).disabled).toBe(true)
    expect((screen.getByLabelText(/crear una materia nueva/i) as HTMLInputElement).checked).toBe(true)
  })

  it('si el servidor falla, muestra el error y no cierra', async () => {
    const { onCancel } = renderModal(others, vi.fn<ConfirmFn>(async () => err({ status: 409, message: 'Conflicto X' })))
    await userEvent.click(confirmButton())
    expect(screen.getByRole('alert').textContent).toContain('Conflicto X')
    expect(onCancel).not.toHaveBeenCalled()
  })

  it('con 1 sola tarea, el texto va en singular', () => {
    render(<DeleteSubjectModal subject={ing} taskCount={1} otherSubjects={others} onCancel={vi.fn()} onConfirm={vi.fn()} />)
    const text = screen.getByRole('dialog').textContent ?? ''
    expect(text).toContain('su tarea')
    expect(text).not.toMatch(/sus tarea\b/)
    expect(screen.getByRole('button', { name: 'Mover 1 tarea y borrar' })).toBeTruthy()
  })

  it('Cancelar no hace cambios', async () => {
    const { onConfirm, onCancel } = renderModal()
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(onCancel).toHaveBeenCalled()
    expect(onConfirm).not.toHaveBeenCalled()
  })
})
