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

function renderModal(otherSubjects = others, onConfirm = vi.fn<ConfirmFn>(async () => ok(undefined)), taskCount = 2, importedCount = 0) {
  const onCancel = vi.fn()
  const onReviewOneByOne = vi.fn()
  render(
    <DeleteSubjectModal
      subject={ing}
      taskCount={taskCount}
      importedCount={importedCount}
      otherSubjects={otherSubjects}
      onCancel={onCancel}
      onConfirm={onConfirm}
      onReviewOneByOne={onReviewOneByOne}
    />,
  )
  return { onConfirm, onCancel, onReviewOneByOne }
}

const mergeButton = () => screen.getByRole('button', { name: 'Fusionar y borrar' })

describe('DeleteSubjectModal (pantalla 27)', () => {
  it('pregunta por la materia y dice cuántas tareas tiene', () => {
    renderModal()
    expect(screen.getByRole('heading').textContent).toBe('¿Borrar «Ingeniería de Software»?')
    expect(screen.getByRole('dialog').textContent).toContain('Tiene 2 tareas')
  })

  it('por defecto propone fusionar con la primera materia existente', async () => {
    const { onConfirm } = renderModal()
    await userEvent.click(mergeButton())
    expect(onConfirm).toHaveBeenCalledWith({ type: 'merge', intoSubjectId: 'bd' })
  })

  it('permite elegir otra materia como destino de la fusión', async () => {
    const { onConfirm } = renderModal()
    await userEvent.click(screen.getByLabelText('Materia de destino'))
    await userEvent.click(await screen.findByRole('option', { name: /Desarrollo Web/ }))
    await userEvent.click(mergeButton())
    expect(onConfirm).toHaveBeenCalledWith({ type: 'merge', intoSubjectId: 'web' })
  })

  it('«Dejar sin materia» pide borrarla sin mover las tareas a otra', async () => {
    const { onConfirm } = renderModal()
    await userEvent.click(screen.getByLabelText(/dejar las tareas/i))
    await userEvent.click(screen.getByRole('button', { name: 'Borrar y dejar sin materia' }))
    expect(onConfirm).toHaveBeenCalledWith({ type: 'unassign' })
  })

  it('si no hay otras materias, no se puede fusionar: queda «Dejar sin materia»', () => {
    renderModal([])
    expect((screen.getByLabelText(/fusionar con otra materia/i) as HTMLInputElement).disabled).toBe(true)
    expect((screen.getByLabelText(/dejar las tareas/i) as HTMLInputElement).checked).toBe(true)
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
    expect(text).toContain('Tiene 1 tarea')
    expect(text).not.toMatch(/1 tareas/)
    expect(screen.getByRole('button', { name: 'Fusionar y borrar' })).toBeTruthy()
  })

  it('«Reasignar tarea por tarea» no borra nada: solo avisa a App', async () => {
    const { onConfirm, onReviewOneByOne } = renderModal()
    await userEvent.click(screen.getByLabelText(/reasignar tarea por tarea/i))
    await userEvent.click(screen.getByRole('button', { name: 'Reasignar una por una' }))
    expect(onReviewOneByOne).toHaveBeenCalledTimes(1)
    expect(onConfirm).not.toHaveBeenCalled()
  })

  it('indica cuántas tareas vienen de Moodle', () => {
    renderModal(others, undefined, 5, 3)
    expect(screen.getByRole('dialog').textContent).toContain('Tiene 5 tareas (3 importadas de Moodle)')
  })

  it('Cancelar no hace cambios', async () => {
    const { onConfirm, onCancel } = renderModal()
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(onCancel).toHaveBeenCalled()
    expect(onConfirm).not.toHaveBeenCalled()
  })
})

describe('DeleteSubjectModal — segunda pregunta de Moodle (pantalla 27)', () => {
  const moodleSubject: Subject = { ...ing, moodleCourseCode: 'REDES-301' }
  function renderMoodle(onConfirm = vi.fn<ConfirmFn>(async () => ok(undefined))) {
    render(<DeleteSubjectModal subject={moodleSubject} taskCount={5} importedCount={3} otherSubjects={others} onCancel={vi.fn()} onConfirm={onConfirm} onReviewOneByOne={vi.fn()} />)
    return onConfirm
  }

  it('una materia manual NO hace la pregunta ni envía policy', async () => {
    const { onConfirm } = renderModal()
    expect(screen.queryByText(/viene de Moodle/i)).toBeNull()
    await userEvent.click(mergeButton())
    expect(onConfirm).toHaveBeenCalledWith({ type: 'merge', intoSubjectId: 'bd' })
  })

  it('una materia de Moodle pregunta y por defecto asigna', async () => {
    const onConfirm = renderMoodle()
    expect(screen.getByText(/Esta materia viene de Moodle \(REDES-301\)/)).toBeTruthy()
    await userEvent.click(mergeButton())
    expect(onConfirm).toHaveBeenCalledWith({ type: 'merge', intoSubjectId: 'bd', policy: 'assign' })
  })

  it('«Volver a crear» envía policy recreate; con «Sin materia» el texto cambia', async () => {
    const onConfirm = renderMoodle()
    await userEvent.click(screen.getByRole('radio', { name: /Borrar y dejar las tareas/ }))
    expect(screen.getByText('Dejar sus tareas «Sin materia»')).toBeTruthy()
    await userEvent.click(screen.getByRole('radio', { name: /Volver a crear/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Borrar y dejar sin materia' }))
    expect(onConfirm).toHaveBeenCalledWith({ type: 'unassign', policy: 'recreate' })
  })

  it('«Reasignar tarea por tarea» no muestra la pregunta (todavía no se borra nada)', async () => {
    renderMoodle()
    await userEvent.click(screen.getByRole('radio', { name: /Reasignar tarea por tarea/ }))
    expect(screen.queryByText(/Esta materia viene de Moodle/)).toBeNull()
  })
})
