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
  { id: 'web', name: 'Desarrollo Web', color: 'blue' },
  { id: 'bd', name: 'Bases de Datos', color: 'emerald' },
]

const values: TaskFormValues = {
  title: 'Repasar conceptos',
  description: '',
  subjectId: 'web',
  priority: 'medium',
  dueDate: '2026-10-30',
  dueTime: null,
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

  // Pantalla 33: solo el título es obligatorio.
  describe('solo el título es obligatorio', () => {
    it('crea con solo el título: sin materia, sin fecha y sin hora', async () => {
      const onSubmit = renderForm({ title: 'Solo título', description: '', subjectId: null, priority: 'medium', dueDate: null, dueTime: null })
      await userEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }))
      expect(onSubmit).toHaveBeenCalledWith({
        title: 'Solo título',
        description: '',
        subjectId: null,
        priority: 'medium',
        dueDate: null,
        dueTime: null,
      })
    })

    it('«Sin materia» es una opción del selector y envía null', async () => {
      const onSubmit = renderForm(values)
      await userEvent.selectOptions(screen.getByLabelText(/materia/i), '')
      await userEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }))
      expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ subjectId: null }))
    })

    it('una tarea sin materia no se marca como «materia eliminada»', () => {
      renderForm({ ...values, subjectId: null })
      const select = screen.getByLabelText(/materia/i) as HTMLSelectElement
      expect(select.selectedOptions[0].textContent).toBe('Sin materia')
    })

    it('sin ninguna materia creada, igual se puede guardar', async () => {
      const onSubmit = vi.fn<SubmitFn>(async () => ok(undefined))
      render(<TaskForm initialValues={{ ...values, subjectId: null }} submitLabel="Guardar cambios" subjects={[]} onSubmit={onSubmit} />)
      await userEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }))
      expect(onSubmit).toHaveBeenCalledTimes(1)
    })
  })

  // Pantalla 04 / 11: hora opcional; sin fecha no hay hora.
  describe('hora de entrega', () => {
    it('sin fecha, el campo de hora está desactivado y lo explica', () => {
      renderForm({ ...values, dueDate: null, dueTime: null })
      expect((screen.getByLabelText(/hora/i) as HTMLInputElement).disabled).toBe(true)
      expect(screen.getByText(/elige una fecha para poder poner una hora/i)).toBeTruthy()
    })

    it('con fecha y sin hora explica que vence a las 23:59', () => {
      renderForm({ ...values, dueDate: '2026-10-30', dueTime: null })
      expect((screen.getByLabelText(/hora/i) as HTMLInputElement).disabled).toBe(false)
      expect(screen.getByText(/sin hora, vence a las 23:59/i)).toBeTruthy()
    })

    it('envía la hora que se escribe', async () => {
      const onSubmit = renderForm({ ...values, dueDate: '2026-10-30', dueTime: null })
      await userEvent.type(screen.getByLabelText(/hora/i), '21:00')
      await userEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }))
      expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ dueDate: '2026-10-30', dueTime: '21:00' }))
    })

    it('«Quitar hora» vuelve a fin del día', async () => {
      const onSubmit = renderForm({ ...values, dueDate: '2026-10-30', dueTime: '21:00' })
      await userEvent.click(screen.getByRole('button', { name: /quitar hora/i }))
      await userEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }))
      expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ dueDate: '2026-10-30', dueTime: null }))
    })

    it('al quitar la fecha se quita también la hora', async () => {
      const onSubmit = renderForm({ ...values, dueDate: '2026-10-30', dueTime: '21:00' })
      await userEvent.click(screen.getByRole('button', { name: 'Sin fecha' }))
      await userEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }))
      expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ dueDate: null, dueTime: null }))
    })
  })

  it('no envía si el título está vacío', async () => {
    const onSubmit = renderForm({ ...values, title: '   ' })
    await userEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }))
    expect(onSubmit).not.toHaveBeenCalled()
    expect(screen.getByRole('alert').textContent).toContain('título')
  })

  // Decisión de Leo (2026-12-14): el título tiene como máximo 250 caracteres.
  describe('título de máximo 250 caracteres', () => {
    it('con 250 caracteres exactos se envía y el contador marca 250/250', async () => {
      const onSubmit = renderForm({ ...values, title: 'a'.repeat(250) })
      expect(screen.getByText('250/250')).toBeTruthy()
      await userEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }))
      expect(onSubmit).toHaveBeenCalled()
    })

    it('con 251 no envía, marca el campo y explica el límite', async () => {
      const onSubmit = renderForm({ ...values, title: 'a'.repeat(251) })
      const input = screen.getByLabelText('Título')
      expect(input.getAttribute('aria-invalid')).toBe('true')
      expect(screen.getByText('251/250')).toBeTruthy()
      await userEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }))
      expect(onSubmit).not.toHaveBeenCalled()
      expect(screen.getByRole('alert').textContent).toContain('250')
    })

    it('el contador solo aparece al acercarse al límite', () => {
      renderForm(values)
      expect(screen.queryByText(/\/250$/)).toBeNull()
    })

    it('no recorta lo pegado en silencio: el texto largo sigue en el campo', async () => {
      renderForm({ ...values, title: '' })
      const input = screen.getByLabelText('Título') as HTMLInputElement
      await userEvent.click(input)
      await userEvent.paste('b'.repeat(260))
      expect(input.value).toHaveLength(260)
      expect(screen.getByText('260/250')).toBeTruthy()
    })
  })

  // Regresión del bug: la tarea apuntaba a una materia borrada ('ing'). El
  // <select> mostraba "Desarrollo Web" (la primera opción) pero el estado
  // seguía siendo 'ing', y al guardar el backend respondía 400.
  describe('tarea cuya materia ya no existe', () => {
    it('el selector lo dice en vez de fingir otra materia', () => {
      renderForm({ ...values, subjectId: 'ing' })
      const select = screen.getByLabelText(/materia/i) as HTMLSelectElement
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
      await userEvent.selectOptions(screen.getByLabelText(/materia/i), 'bd')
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
