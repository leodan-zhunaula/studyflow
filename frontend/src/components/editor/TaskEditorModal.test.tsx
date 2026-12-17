// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Subject, Task } from '../../types'
import { TaskEditorModal } from './TaskEditorModal'

afterEach(cleanup)

const TODAY = '2026-12-12'
const subjects: Subject[] = [
  { id: 'redes', name: 'Redes', color: 'blue' },
  { id: 'ing', name: 'Ing. de software', color: 'emerald' },
  { id: 'ingles', name: 'Inglés', color: 'cyan' },
]
const base: Task = {
  id: 't1', title: 'Entregar informe', description: 'Subir el PDF', subjectId: 'redes', priority: 'high', dueDate: TODAY, dueTime: null, completed: false,
  source: 'manual', linkedToMoodle: false, moodleUpdatedAt: null, externalUrl: null, createdAt: '2026-12-02T10:00:00Z', updatedAt: '2026-12-02T10:00:00Z',
} as Task

function setup(task: Partial<Task> = {}, over: Partial<React.ComponentProps<typeof TaskEditorModal>> = {}) {
  const props = {
    task: { ...base, ...task } as Task,
    tasks: [],
    subjects,
    today: TODAY,
    onClose: vi.fn(),
    onSave: vi.fn().mockResolvedValue({ ok: true, value: {} }),
    onDelete: vi.fn(),
    onCreateSubject: vi.fn().mockResolvedValue({ id: 'nueva', name: 'Ing', color: 'rose' }),
    onNavigate: vi.fn(),
    onReverted: vi.fn(),
    hasPrev: true,
    hasNext: false,
    ...over,
  }
  render(<TaskEditorModal {...props} />)
  return props
}

const save = () => screen.getByRole('button', { name: /Guardar cambios|Guardando/ }) as HTMLButtonElement

describe('TaskEditorModal — edición en línea', () => {
  it('muestra los datos y «Guardar cambios» está desactivado hasta que cambias algo', async () => {
    setup()
    expect((screen.getByLabelText('Título') as HTMLInputElement).value).toBe('Entregar informe')
    expect((screen.getByLabelText('Descripción') as HTMLTextAreaElement).value).toBe('Subir el PDF')
    expect(save().disabled).toBe(true)
    await userEvent.type(screen.getByLabelText('Título'), ' final')
    expect(save().disabled).toBe(false)
  })

  it('guarda el título editado con el resto de valores', async () => {
    const { onSave } = setup()
    const title = screen.getByLabelText('Título')
    await userEvent.clear(title)
    await userEvent.type(title, '  Informe v2 ')
    await userEvent.click(save())
    expect(onSave).toHaveBeenCalledWith({ title: 'Informe v2', description: 'Subir el PDF', subjectId: 'redes', priority: 'high', dueDate: TODAY, dueTime: null, reminders: null, reminderAt: null }, false)
  })

  it('un título vacío o de más de 250 caracteres no se envía y explica por qué', async () => {
    const { onSave } = setup()
    const title = screen.getByLabelText('Título')
    await userEvent.clear(title)
    await userEvent.type(title, ' ')
    await userEvent.click(save())
    expect(screen.getByRole('alert').textContent).toContain('obligatorio')
    await userEvent.clear(title)
    await userEvent.click(title)
    await userEvent.paste('a'.repeat(251))
    await userEvent.click(save())
    expect(screen.getByRole('alert').textContent).toContain('250')
    expect(onSave).not.toHaveBeenCalled()
  })

  it('si la API falla, el motivo se ve DENTRO de la ventana y se conserva lo escrito', async () => {
    const onSave = vi.fn().mockResolvedValue({ ok: false, error: { status: 500, message: 'Error del servidor (500)' } })
    setup({}, { onSave })
    await userEvent.type(screen.getByLabelText('Título'), 'x')
    await userEvent.click(save())
    expect((await screen.findByRole('alert')).textContent).toContain('Error del servidor (500)')
    expect((screen.getByLabelText('Título') as HTMLInputElement).value).toBe('Entregar informex')
  })

  it('Prioridad y Estado se eligen en su selector; «Completada» se envía aparte', async () => {
    const { onSave } = setup()
    await userEvent.click(screen.getByRole('button', { name: 'Prioridad: abrir selector' }))
    await userEvent.click(screen.getByRole('option', { name: /Baja/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Estado: abrir selector' }))
    await userEvent.click(screen.getByRole('option', { name: 'Completada' }))
    await userEvent.click(save())
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ priority: 'low' }), true)
  })
})

describe('TaskEditorModal — selector de fecha (pantalla 11)', () => {
  async function openDate() {
    await userEvent.click(screen.getByRole('button', { name: 'Fecha: abrir selector' }))
    return screen.getByRole('dialog', { name: 'Elegir fecha y hora' })
  }

  it('«Mañana» cambia el día y «Sin fecha» quita día y hora', async () => {
    const { onSave } = setup({ dueTime: '18:00' })
    const panel = await openDate()
    await userEvent.click(within(panel).getByRole('option', { name: /Mañana/ }))
    await userEvent.click(save())
    expect(onSave).toHaveBeenLastCalledWith(expect.objectContaining({ dueDate: '2026-12-13', dueTime: '18:00' }), false)
    const panel2 = await openDate()
    await userEvent.click(within(panel2).getByRole('option', { name: /Sin fecha/ }))
    await userEvent.click(save())
    expect(onSave).toHaveBeenLastCalledWith(expect.objectContaining({ dueDate: null, dueTime: null }), false)
  })

  it('«Próxima semana» es el lunes siguiente', async () => {
    const { onSave } = setup()
    const panel = await openDate()
    await userEvent.click(within(panel).getByRole('option', { name: /Próxima semana/ }))
    await userEvent.click(save())
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ dueDate: '2026-12-14' }), false)
  })

  it('se puede elegir un día del mes y escribir una hora; 23:59 equivale a «sin hora»', async () => {
    const { onSave } = setup()
    const panel = await openDate()
    await userEvent.click(within(panel).getByRole('gridcell', { name: /^Mié 16 dic/i }))
    await userEvent.click(within(panel).getByRole('button', { name: /23:59/ }))
    await userEvent.type(within(panel).getByLabelText('Hora'), '8:30{Enter}')
    await userEvent.click(save())
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ dueDate: '2026-12-16', dueTime: '08:30' }), false)
  })

  it('una hora inválida se avisa y no se aplica', async () => {
    setup()
    const panel = await openDate()
    await userEvent.click(within(panel).getByRole('button', { name: /23:59/ }))
    await userEvent.type(within(panel).getByLabelText('Hora'), '25:99{Enter}')
    expect(within(panel).getByRole('alert').textContent).toContain('hora válida')
    expect(save().disabled).toBe(true)
  })

  it('Esc cierra solo el selector, no la ventana', async () => {
    const { onClose } = setup()
    await openDate()
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('dialog', { name: 'Elegir fecha y hora' })).toBeNull()
    expect(onClose).not.toHaveBeenCalled()
    await userEvent.keyboard('{Escape}')
    expect(onClose).toHaveBeenCalled()
  })
})

describe('TaskEditorModal — selector de materia (pantalla 12)', () => {
  it('filtra al escribir y elige', async () => {
    const { onSave } = setup()
    await userEvent.click(screen.getByRole('button', { name: 'Materia: abrir selector' }))
    await userEvent.type(screen.getByLabelText('Buscar o crear materia'), 'ing')
    const list = screen.getByRole('listbox', { name: 'Materias' })
    expect(within(list).getAllByRole('option').map((o) => o.textContent?.trim())).toEqual(['Sin materia', 'Ing. de software', 'Inglés'])
    await userEvent.click(within(list).getByRole('option', { name: 'Inglés' }))
    await userEvent.click(save())
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ subjectId: 'ingles' }), false)
  })

  it('«Crear materia «…»» la crea y la selecciona; si ya existe, no se ofrece', async () => {
    const { onCreateSubject, onSave } = setup()
    await userEvent.click(screen.getByRole('button', { name: 'Materia: abrir selector' }))
    await userEvent.type(screen.getByLabelText('Buscar o crear materia'), 'Ing')
    expect(screen.getByRole('button', { name: /Crear materia «Ing»/ })).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: /Crear materia «Ing»/ }))
    expect(onCreateSubject).toHaveBeenCalledWith('Ing')
    await userEvent.click(save())
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ subjectId: 'nueva' }), false)
  })

  it('sin red para crear: avisa y no selecciona nada', async () => {
    setup({}, { onCreateSubject: vi.fn().mockResolvedValue(null) })
    await userEvent.click(screen.getByRole('button', { name: 'Materia: abrir selector' }))
    await userEvent.type(screen.getByLabelText('Buscar o crear materia'), 'Zzz')
    await userEvent.click(screen.getByRole('button', { name: /Crear materia/ }))
    expect((await screen.findByRole('alert')).textContent).toContain('No se pudo crear')
  })

  it('«Sin materia» deja subjectId en null', async () => {
    const { onSave } = setup()
    await userEvent.click(screen.getByRole('button', { name: 'Materia: abrir selector' }))
    await userEvent.click(screen.getByRole('option', { name: 'Sin materia' }))
    await userEvent.click(save())
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ subjectId: null }), false)
  })
})

describe('TaskEditorModal — Moodle, recordatorio y acciones', () => {
  it('una tarea vinculada muestra el aviso de Moodle, «Lo actualiza Moodle», Mis cambios y el enlace', () => {
    setup({ source: 'moodle', linkedToMoodle: true, externalUrl: 'https://aula.test/mod/1' })
    expect(screen.getByText(/Viene de Moodle, la fuente de verdad/)).toBeTruthy()
    expect(screen.getAllByText('Lo actualiza Moodle')).toHaveLength(2)
    expect(screen.getByRole('region', { name: 'Mis cambios' })).toBeTruthy()
    expect(screen.getByRole('link', { name: /Abrir en Moodle/ }).getAttribute('href')).toBe('https://aula.test/mod/1')
  })

  it('una tarea manual no muestra nada de Moodle', () => {
    setup()
    expect(screen.queryByText(/Viene de Moodle/)).toBeNull()
    expect(screen.queryByRole('region', { name: 'Mis cambios' })).toBeNull()
  })

  describe('recordatorio de la tarea (pantallas 35 y 60)', () => {
    const abrir = () => userEvent.click(screen.getByRole('button', { name: 'Recordatorio: abrir selector' }))
    const campo = () => screen.getByRole('button', { name: 'Recordatorio: abrir selector' })
    afterEach(() => localStorage.clear())

    it('ofrece los presets de Figma y ya no dice que se guarda solo en este navegador (CP-010 integrado)', async () => {
      setup()
      await abrir()
      for (const nombre of ['Usar el general', '1 hora antes', '1 día antes a las 20:00', '2 días antes', 'Personalizado…', 'Sin recordatorio']) {
        expect(screen.getByRole('option', { name: new RegExp(nombre) })).toBeTruthy()
      }
      expect(screen.queryByText(/se guarda solo en este navegador/)).toBeNull()
      expect(screen.getByText(/Solo cambia esta tarea/)).toBeTruthy()
    })

    it('un preset se elige y viaja en el PUT como reminders; la tarea que vuelve de la API lo muestra', async () => {
      const { onSave } = setup()
      await abrir()
      await userEvent.click(screen.getByRole('option', { name: /^1 hora antes/ }))
      expect(campo().textContent).toContain('1 hora antes')
      expect(save().disabled).toBe(false) // cambiar solo el recordatorio también deja guardar
      await userEvent.click(save())
      expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ reminders: [60], reminderAt: null }), false)
      cleanup()
      setup({ reminders: [60], reminderAt: null }) // la API devuelve la tarea con su recordatorio
      expect(campo().textContent).toContain('1 hora antes')
    })

    it('«Sin recordatorio» viaja como lista vacía y se muestra al volver', async () => {
      const { onSave } = setup()
      await abrir()
      await userEvent.click(screen.getByRole('option', { name: 'Sin recordatorio' }))
      await userEvent.click(save())
      expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ reminders: [], reminderAt: null }), false)
      cleanup()
      setup({ reminders: [], reminderAt: null })
      expect(campo().textContent).toContain('Sin recordatorio')
    })

    it('«Personalizado…» abre el selector de día y hora SIN atajos y con la cabecera «Avisarme el …»', async () => {
      setup({ dueDate: '2026-12-20' })
      await abrir()
      await userEvent.click(screen.getByRole('option', { name: /^Personalizado/ }))
      const panel = screen.getByRole('dialog', { name: 'Elegir día y hora del aviso' })
      expect(panel.textContent).toMatch(/Avisarme el sáb 19 dic · 20:00/) // el día anterior a la entrega
      expect(within(panel).queryByRole('listbox', { name: 'Atajos de fecha' })).toBeNull()
      await userEvent.click(within(panel).getByRole('gridcell', { name: /^Mié 16 dic/i }))
      expect(panel.textContent).toMatch(/Avisarme el mié 16 dic · 20:00/)
      expect(campo().textContent).toContain('Mié 16 dic · 20:00')
    })

    it('un aviso posterior a la fecha límite muestra el error en el campo y NO guarda', async () => {
      const { onSave } = setup({ dueDate: '2026-12-20' })
      await abrir()
      await userEvent.click(screen.getByRole('option', { name: /^Personalizado/ }))
      const panel = screen.getByRole('dialog', { name: 'Elegir día y hora del aviso' })
      await userEvent.click(within(panel).getByRole('gridcell', { name: /^Lun 21 dic/i }))
      expect(screen.getAllByRole('alert').some((a) => /posterior a la fecha límite/.test(a.textContent ?? ''))).toBe(true)
      expect(save().disabled).toBe(true) // el botón se desactiva mientras el aviso sea inválido
      await userEvent.click(save())
      expect(onSave).not.toHaveBeenCalled()
    })

    it('un aviso anterior a la creación de la tarea: error junto al campo, botón desactivado y no guarda', async () => {
      // La tarea llegó el 18 dic; un aviso el 16 dic no tiene sentido (regla de Leo, 17 dic).
      const { onSave } = setup({ dueDate: '2026-12-20', createdAt: new Date('2026-12-18T12:00:00').toISOString() })
      await abrir()
      await userEvent.click(screen.getByRole('option', { name: /^Personalizado/ }))
      const panel = screen.getByRole('dialog', { name: 'Elegir día y hora del aviso' })
      await userEvent.click(within(panel).getByRole('gridcell', { name: /^Mié 16 dic/i }))
      expect(screen.getAllByRole('alert').some((a) => /anterior a la fecha en que se creó/.test(a.textContent ?? ''))).toBe(true)
      expect(save().disabled).toBe(true)
      expect(onSave).not.toHaveBeenCalled()
      // Al corregirlo (día 19, posterior a la creación) el error desaparece y se puede guardar.
      await userEvent.click(within(panel).getByRole('gridcell', { name: /^Sáb 19 dic/i }))
      expect(screen.queryByText(/anterior a la fecha en que se creó/)).toBeNull()
      expect(save().disabled).toBe(false)
    })
  })

  describe('límite de descripción (Q-05)', () => {
    const escribir = (texto: string) => fireEvent.change(screen.getByLabelText('Descripción'), { target: { value: texto } })
    const larga = 'x'.repeat(3500)

    it('tarea manual: pasar de 3 000 muestra el error, desactiva guardar y no llama a onSave', async () => {
      const { onSave } = setup()
      escribir('a'.repeat(3001))
      expect(screen.getByRole('alert').textContent).toMatch(/no puede tener más de 3000/)
      expect(save().disabled).toBe(true)
      await userEvent.click(save())
      expect(onSave).not.toHaveBeenCalled()
    })

    it('tarea manual: exactamente 3 000 se puede guardar', async () => {
      const { onSave } = setup()
      escribir('a'.repeat(3000))
      expect(save().disabled).toBe(false)
      await userEvent.click(save())
      expect(onSave).toHaveBeenCalled()
    })

    it('Moodle con descripción larga: editar OTRO campo no se bloquea y no se marca como error', async () => {
      const { onSave } = setup({ source: 'moodle', linkedToMoodle: true, description: larga })
      expect(screen.queryByRole('alert')).toBeNull()
      expect(screen.getByText(/Viene así de Moodle/)).toBeTruthy()
      await userEvent.type(screen.getByLabelText('Título'), ' b')
      expect(save().disabled).toBe(false)
      await userEvent.click(save())
      expect(onSave).toHaveBeenCalled()
    })

    it('Moodle con descripción larga: si la persona la edita y sigue pasando de 3 000, se bloquea', () => {
      setup({ source: 'moodle', linkedToMoodle: true, description: larga })
      escribir(larga + 'más')
      expect(screen.getByRole('alert').textContent).toMatch(/no puede tener más de 3000/)
      expect(save().disabled).toBe(true)
    })

    it('la ventana «Ampliar» también bloquea «Listo» al pasarse', async () => {
      setup()
      await userEvent.click(screen.getByRole('button', { name: 'Ampliar descripción' }))
      fireEvent.change(screen.getByLabelText('Descripción de la tarea'), { target: { value: 'a'.repeat(3001) } })
      expect((screen.getByRole('button', { name: 'Listo' }) as HTMLButtonElement).disabled).toBe(true)
    })
  })

  it('eliminar, navegar y cancelar avisan al padre', async () => {
    const { onDelete, onNavigate, onClose } = setup()
    await userEvent.click(screen.getByRole('button', { name: 'Eliminar tarea' }))
    expect(onDelete).toHaveBeenCalledWith('t1')
    await userEvent.click(screen.getByRole('button', { name: 'Tarea anterior' }))
    expect(onNavigate).toHaveBeenCalledWith(-1)
    expect((screen.getByRole('button', { name: 'Tarea siguiente' }) as HTMLButtonElement).disabled).toBe(true)
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(onClose).toHaveBeenCalled()
  })
})
