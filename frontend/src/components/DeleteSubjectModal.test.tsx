// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ApiResult } from '../api/client'
import type { Subject } from '../types'
import { err, ok } from '../utils/result'
import { DeleteSubjectModal, type DeleteChoice } from './DeleteSubjectModal'

afterEach(cleanup)

const ing: Subject = { id: 'ing', name: 'Ingeniería de Software', color: 'indigo' }
const others: Subject[] = [
  { id: 'bd', name: 'Bases de Datos', color: 'emerald' },
  { id: 'web', name: 'Desarrollo Web', color: 'blue' },
]

type ConfirmFn = (choice: DeleteChoice) => Promise<ApiResult<unknown>>

function renderModal(otherSubjects = others, onConfirm = vi.fn<ConfirmFn>(async () => ok(undefined)), taskCount = 2) {
  const onCancel = vi.fn()
  const onReviewOneByOne = vi.fn()
  render(
    <DeleteSubjectModal
      subject={ing}
      taskCount={taskCount}
      otherSubjects={otherSubjects}
      onCancel={onCancel}
      onConfirm={onConfirm}
      onReviewOneByOne={onReviewOneByOne}
    />,
  )
  return { onConfirm, onCancel, onReviewOneByOne }
}

const mergeButton = () => screen.getByRole('button', { name: /fusionar 2 tareas y borrar/i })

describe('DeleteSubjectModal (pantalla 27)', () => {
  it('dice cuántas tareas tiene la materia', () => {
    renderModal()
    expect(screen.getByRole('heading').textContent).toContain('2 tareas')
  })

  it('por defecto propone fusionar con la primera materia existente', async () => {
    const { onConfirm } = renderModal()
    await userEvent.click(mergeButton())
    expect(onConfirm).toHaveBeenCalledWith({ type: 'merge', intoSubjectId: 'bd' })
  })

  it('permite elegir otra materia como destino de la fusión', async () => {
    const { onConfirm } = renderModal()
    await userEvent.selectOptions(screen.getByLabelText('Materia de destino'), 'web')
    await userEvent.click(mergeButton())
    expect(onConfirm).toHaveBeenCalledWith({ type: 'merge', intoSubjectId: 'web' })
  })

  it('«Dejar sin materia» pide borrarla sin mover las tareas a otra', async () => {
    const { onConfirm } = renderModal()
    await userEvent.click(screen.getByLabelText(/dejar sin materia/i))
    await userEvent.click(screen.getByRole('button', { name: /dejar 2 tareas sin materia y borrar/i }))
    expect(onConfirm).toHaveBeenCalledWith({ type: 'unassign' })
  })

  it('si no hay otras materias, no se puede fusionar: queda «Dejar sin materia»', () => {
    renderModal([])
    expect((screen.getByLabelText(/fusionar con otra materia/i) as HTMLInputElement).disabled).toBe(true)
    expect((screen.getByLabelText(/dejar sin materia/i) as HTMLInputElement).checked).toBe(true)
  })

  it('si el servidor falla, muestra el error y no cierra', async () => {
    const { onCancel } = renderModal(others, vi.fn<ConfirmFn>(async () => err({ status: 409, message: 'Conflicto X' })))
    await userEvent.click(mergeButton())
    expect(screen.getByRole('alert').textContent).toContain('Conflicto X')
    expect(onCancel).not.toHaveBeenCalled()
  })

  it('con 1 sola tarea, el texto va en singular', () => {
    renderModal(others, undefined, 1)
    const text = screen.getByRole('dialog').textContent ?? ''
    expect(text).toContain('su tarea')
    expect(text).not.toMatch(/sus tarea\b/)
    expect(screen.getByRole('button', { name: 'Fusionar 1 tarea y borrar' })).toBeTruthy()
  })

  it('«Reasignar una por una» avisa y no borra nada', async () => {
    const { onConfirm, onReviewOneByOne } = renderModal()
    await userEvent.click(screen.getByRole('button', { name: 'Reasignar una por una' }))
    expect(onReviewOneByOne).toHaveBeenCalledTimes(1)
    expect(onConfirm).not.toHaveBeenCalled()
  })

  it('Cancelar no hace cambios', async () => {
    const { onConfirm, onCancel } = renderModal()
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(onCancel).toHaveBeenCalled()
    expect(onConfirm).not.toHaveBeenCalled()
  })
})
