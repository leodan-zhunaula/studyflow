// @vitest-environment jsdom
// ↑ Este comentario le dice a Vitest que ESTE archivo necesita un "navegador
// simulado" (jsdom) para poder pintar componentes. Las pruebas de utils/ no lo
// necesitan y siguen corriendo en Node, más rápido.

import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ApiResult } from '../api/client'
import type { Subject, TaskFormValues } from '../types'
import { err, ok } from '../utils/result'
import { TaskForm } from './TaskForm'

// Testing Library prueba el componente COMO LO USA UNA PERSONA: busca por el
// texto visible o la etiqueta (getByLabelText, getByRole) y hace clic o
// escribe con userEvent. No mira el estado interno de React.

afterEach(cleanup) // desmonta lo pintado para que cada prueba empiece limpia

const subjects: Subject[] = [
  { id: 'web', name: 'Desarrollo Web', color: 'bg-blue-500/20' },
  { id: 'bd', name: 'Bases de Datos', color: 'bg-emerald-500/20' },
]

const values: TaskFormValues = {
  title: 'Repasar conceptos',
  description: '',
  subjectId: 'web',
  priority: 'medium',
  dueDate: '2026-10-30',
}

// El tipo explícito evita que TypeScript deduzca uno demasiado estrecho a
// partir del valor por defecto (solo éxitos) y rechace los mocks de error.
type SubmitFn = (values: TaskFormValues) => Promise<ApiResult<unknown>>

function renderForm(initial: TaskFormValues, onSubmit = vi.fn<SubmitFn>(async () => ok(undefined))) {
  render(<TaskForm initialValues={initial} submitLabel="Guardar cambios" subjects={subjects} onSubmit={onSubmit} />)
  return onSubmit
}

describe('TaskForm', () => {
  it('envía los valores cuando todo es válido', async () => {
    const onSubmit = renderForm(values)
    await userEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }))
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ title: 'Repasar conceptos', subjectId: 'web' }))
  })

  it('no envía si el título está vacío', async () => {
    const onSubmit = renderForm({ ...values, title: '   ' })
    await userEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }))
    expect(onSubmit).not.toHaveBeenCalled()
    expect(screen.getByRole('alert').textContent).toContain('título')
  })

  // Regresión del bug: la tarea apuntaba a una materia borrada ('ing'). El
  // <select> mostraba "Desarrollo Web" (la primera opción) pero el estado
  // seguía siendo 'ing', y al guardar el backend respondía 400.
  describe('tarea cuya materia ya no existe', () => {
    it('el selector lo dice en vez de fingir otra materia', () => {
      renderForm({ ...values, subjectId: 'ing' })
      const select = screen.getByLabelText('Materia') as HTMLSelectElement
      expect(select.selectedOptions[0].textContent).toMatch(/materia eliminada/i)
    })

    it('no envía y pide elegir una materia', async () => {
      const onSubmit = renderForm({ ...values, subjectId: 'ing' })
      await userEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }))
      expect(onSubmit).not.toHaveBeenCalled()
      expect(screen.getByRole('alert').textContent).toMatch(/elige una materia/i)
    })

    it('tras elegir una materia válida, sí envía', async () => {
      const onSubmit = renderForm({ ...values, subjectId: 'ing' })
      await userEvent.selectOptions(screen.getByLabelText('Materia'), 'bd')
      await userEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }))
      expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ subjectId: 'bd' }))
    })
  })

  // Regresión del bug: el error del servidor se pintaba DETRÁS del modal.
  it('muestra DENTRO del formulario el error que devuelve el servidor', async () => {
    renderForm(values, vi.fn<SubmitFn>(async () => err({ status: 400, message: "La materia con id 'ing' no existe." })))
    await userEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }))
    expect(screen.getByRole('alert').textContent).toContain("La materia con id 'ing' no existe.")
    // El formulario conserva lo que escribió el usuario.
    expect((screen.getByLabelText('Título') as HTMLInputElement).value).toBe('Repasar conceptos')
  })
})
