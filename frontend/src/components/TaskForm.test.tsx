// @vitest-environment jsdom
// ↑ Este comentario le dice a Vitest que ESTE archivo necesita un "navegador
// simulado" (jsdom) para poder pintar componentes. Las pruebas de utils/ no lo
// necesitan y siguen corriendo en Node, más rápido.

import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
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

// El campo Materia es un Combobox (v0.5): se escribe para filtrar y se elige de la lista.
async function elegirMateria(nombre: string) {
  await userEvent.click(screen.getByLabelText(/materia/i))
  await userEvent.click(await screen.findByRole('option', { name: new RegExp(nombre, 'i') }))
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

    it('«Sin materia» es una opción de la lista y envía null', async () => {
      const onSubmit = renderForm(values)
      await elegirMateria('Sin materia')
      await userEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }))
      expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ subjectId: null }))
    })

    it('una tarea sin materia no se marca como «materia eliminada»', () => {
      renderForm({ ...values, subjectId: null })
      expect((screen.getByLabelText(/materia/i) as HTMLInputElement).value).toBe('')
      expect(screen.queryByText(/se borró/i)).toBeNull()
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
    it('el campo lo dice en vez de fingir otra materia', () => {
      renderForm({ ...values, subjectId: 'ing' })
      expect((screen.getByLabelText(/materia/i) as HTMLInputElement).value).toBe('')
      expect(screen.getByText(/La materia de esta tarea se borró/i)).toBeTruthy()
    })

    it('no envía y pide elegir una materia', async () => {
      const onSubmit = renderForm({ ...values, subjectId: 'ing' })
      await userEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }))
      expect(onSubmit).not.toHaveBeenCalled()
      expect(screen.getByRole('alert').textContent).toMatch(/elige una materia/i)
    })

    it('tras elegir una materia válida, sí envía', async () => {
      const onSubmit = renderForm({ ...values, subjectId: 'ing' })
      await elegirMateria('Bases de Datos')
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

describe('TaskForm — Materia con Combobox (v0.5, Figma 67)', () => {
  const base = { title: 'Repasar', description: '', subjectId: null, priority: 'medium' as const, dueDate: null, dueTime: null }

  it('filtra al escribir, sin distinguir mayúsculas ni tildes', async () => {
    render(<TaskForm initialValues={base} submitLabel="Crear tarea" subjects={subjects} onSubmit={vi.fn<SubmitFn>(async () => ok(undefined))} />)
    await userEvent.type(screen.getByLabelText(/materia/i), 'DESARROLLO')
    // Dentro de la lista del combobox (el <select> de Prioridad también tiene opciones).
    const opciones = within(screen.getByRole('listbox')).getAllByRole('option').map((o) => o.textContent)
    expect(opciones).toEqual(['Desarrollo Web'])
  })

  it('↓ y Enter eligen con el teclado', async () => {
    const onSubmit = vi.fn<SubmitFn>(async () => ok(undefined))
    render(<TaskForm initialValues={base} submitLabel="Crear tarea" subjects={subjects} onSubmit={onSubmit} />)
    const campo = screen.getByLabelText(/materia/i)
    await userEvent.type(campo, 'bases{ArrowDown}{Enter}')
    await userEvent.click(screen.getByRole('button', { name: 'Crear tarea' }))
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ subjectId: 'bd' }))
  })

  it('si no existe, ofrece crearla y la deja elegida', async () => {
    const onSubmit = vi.fn<SubmitFn>(async () => ok(undefined))
    // Como en la app: al crearla, la materia entra en la lista que recibe el formulario.
    function Harness() {
      const [lista, setLista] = useState(subjects)
      return (
        <TaskForm
          initialValues={base}
          submitLabel="Crear tarea"
          subjects={lista}
          onSubmit={onSubmit}
          onCreateSubject={async (name) => {
            const made = { id: 'nueva', name, color: 'rose' }
            setLista((prev) => [...prev, made])
            return made
          }}
        />
      )
    }
    render(<Harness />)
    await userEvent.type(screen.getByLabelText(/materia/i), 'Robótica')
    await userEvent.click(screen.getByRole('option', { name: /Crear materia «Robótica»/ }))
    await waitFor(() => expect((screen.getByLabelText(/materia/i) as HTMLInputElement).value).toBe('Robótica'))
    await userEvent.click(screen.getByRole('button', { name: 'Crear tarea' }))
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ subjectId: 'nueva' }))
  })

  it('sin coincidencias y sin poder crear, lo dice', async () => {
    render(<TaskForm initialValues={base} submitLabel="Crear tarea" subjects={subjects} onSubmit={vi.fn<SubmitFn>(async () => ok(undefined))} />)
    await userEvent.type(screen.getByLabelText(/materia/i), 'zzz')
    expect(screen.getByText(/Ninguna opción coincide con «zzz»/)).toBeTruthy()
  })
})

describe('TaskForm — límite de descripción (Q-05)', () => {
  const escribir = (texto: string) => fireEvent.change(screen.getByLabelText(/^Descripción/), { target: { value: texto } })

  it('con 3 000 caracteres no hay aviso de error y se puede guardar', async () => {
    const onSubmit = renderForm(values)
    escribir('a'.repeat(3000))
    expect(screen.getByText(/^3000\/3000/)).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }))
    expect(onSubmit).toHaveBeenCalled()
  })

  it('con 3 001 muestra el contador en rojo, desactiva guardar y no llama a la API', async () => {
    const onSubmit = renderForm(values)
    escribir('a'.repeat(3001))
    expect(screen.getByRole('alert').textContent).toMatch(/3001\/3000.*no puede tener más de 3000/)
    const boton = screen.getByRole('button', { name: 'Guardar cambios' }) as HTMLButtonElement
    expect(boton.disabled).toBe(true)
    await userEvent.click(boton)
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('no muestra contador mientras la descripción es corta', () => {
    renderForm(values)
    escribir('hola')
    expect(screen.queryByText(/\/3000/)).toBeNull()
  })
})
