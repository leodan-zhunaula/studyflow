// @vitest-environment jsdom
import { cleanup, createEvent, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Task } from '../types'
import { KanbanBoard } from './KanbanBoard'

const TODAY = '2026-12-12'
function task(id: string, over: Partial<Task> = {}): Task {
  return {
    id, title: id, description: '', subjectId: null, priority: 'medium', dueDate: '2026-12-01', dueTime: null, completed: false,
    source: 'manual', linkedToMoodle: false, moodleUpdatedAt: null, externalUrl: null, createdAt: '2026-12-01T00:00:00Z', updatedAt: '2026-12-01T00:00:00Z',
    ...over,
  } as Task
}

// requestAnimationFrame controlado a mano: cada `frame()` ejecuta un cuadro del autodesplazamiento.
let queue = new Map<number, FrameRequestCallback>()
let nextId = 1
const frame = () => {
  const run = [...queue.values()]
  queue = new Map()
  run.forEach((cb) => cb(0))
}

beforeEach(() => {
  queue = new Map()
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
    queue.set(nextId, cb)
    return nextId++
  })
  vi.stubGlobal('cancelAnimationFrame', (id: number) => queue.delete(id))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function setup(tasks: Task[]) {
  const props = { tasks, subjects: [], today: TODAY, nowTime: '10:00', onToggle: vi.fn(), onEdit: vi.fn(), onDelete: vi.fn(), onOpen: vi.fn(), onMove: vi.fn(), onAdd: vi.fn() }
  const { container } = render(<KanbanBoard {...props} />)
  const scroller = container.querySelector('div.overflow-x-auto') as HTMLDivElement
  // jsdom no calcula medidas: simulamos un carrusel de 1000 px de ancho en x = 0…1000.
  scroller.getBoundingClientRect = () => ({ left: 0, right: 1000, top: 0, bottom: 500, width: 1000, height: 500, x: 0, y: 0, toJSON: () => ({}) })
  return { scroller, props }
}

describe('KanbanBoard — carrusel', () => {
  it('«Mostrar N más» despliega las tarjetas de una columna con más de 3', () => {
    setup([task('a'), task('b'), task('c'), task('d'), task('e')])
    expect(screen.queryByText('e')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Mostrar 2 más' }))
    expect(screen.getByText('e')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Mostrar menos' })).toBeTruthy()
  })

  it('al arrastrar cerca del borde derecho el carrusel avanza; en el centro no se mueve; al soltar se detiene', () => {
    const { scroller } = setup([task('a')])
    const card = screen.getByText('a').closest('li') as HTMLElement
    fireEvent.dragStart(card, { dataTransfer: { setData: vi.fn(), effectAllowed: '' } })
    // Mientras se arrastra se apaga el imán (snap), que devolvería el carrusel a su sitio.
    expect(scroller.className).not.toContain('snap-x')

    const over = (x: number) => fireEvent(scroller, Object.assign(createEvent.dragOver(scroller), { clientX: x }))

    over(990) // borde derecho
    scroller.scrollLeft = 0
    frame()
    frame()
    expect(scroller.scrollLeft).toBeGreaterThan(10)

    const before = scroller.scrollLeft
    over(500) // centro
    frame()
    expect(scroller.scrollLeft).toBe(before)

    over(5) // borde izquierdo: vuelve
    frame()
    expect(scroller.scrollLeft).toBeLessThan(before)

    fireEvent.dragEnd(card)
    expect(scroller.className).toContain('snap-x')
    const after = scroller.scrollLeft
    over(990)
    frame()
    expect(scroller.scrollLeft).toBe(after)
  })
})

describe('KanbanBoard — «Añadir tarea» arriba de la columna (v0.5, punto 4b)', () => {
  it('el botón está justo bajo la cabecera, ANTES de las tarjetas, y no se repite en la cabecera', () => {
    const { props } = setup([task('a', { dueDate: TODAY })])
    const hoy = screen.getByRole('heading', { name: 'Hoy' }).closest('section') as HTMLElement
    const botones = [...hoy.querySelectorAll('button')].map((b) => b.textContent?.trim())
    expect(botones.filter((t) => t === 'Añadir tarea')).toHaveLength(1)
    // El «+» de la cabecera de Figma desapareció: era la misma acción dos veces.
    expect(hoy.querySelector('button[aria-label="Añadir tarea en Hoy"]')).toBeNull()
    // Orden en el DOM: el botón va antes que la lista de tarjetas.
    const añadir = [...hoy.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Añadir tarea') as HTMLElement
    const lista = hoy.querySelector('ul') as HTMLElement
    expect(añadir.compareDocumentPosition(lista) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(props.onAdd).not.toHaveBeenCalled()
  })

  it('con el tablero vacío sigue visible en Hoy, Próximas y Sin fecha, y no en Vencidas ni Completadas', () => {
    setup([])
    const conBoton = ['Hoy', 'Próximas', 'Sin fecha']
    for (const titulo of conBoton) {
      const col = screen.getByRole('heading', { name: titulo }).closest('section') as HTMLElement
      expect([...col.querySelectorAll('button')].some((b) => b.textContent?.trim() === 'Añadir tarea')).toBe(true)
    }
    for (const titulo of ['Vencidas', 'Completadas']) {
      const col = screen.getByRole('heading', { name: titulo }).closest('section') as HTMLElement
      expect([...col.querySelectorAll('button')].some((b) => b.textContent?.trim() === 'Añadir tarea')).toBe(false)
    }
    expect(screen.getByText('Nada vencido. ¡Bien!')).toBeTruthy()
    expect(screen.getByText('Sin entregas próximas.')).toBeTruthy()
  })

  it('pulsarlo pide crear una tarea en esa columna', async () => {
    const { props } = setup([])
    const sinFecha = screen.getByRole('heading', { name: 'Sin fecha' }).closest('section') as HTMLElement
    const boton = [...sinFecha.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Añadir tarea') as HTMLElement
    fireEvent.click(boton)
    expect(props.onAdd).toHaveBeenCalledWith('noDate')
  })
})

describe('KanbanBoard — nota de «Completadas» (CP-011 integrado)', () => {
  it('avisa que las completadas se borran solas a las 24 h, solo en esa columna', () => {
    setup([task('a', { completed: true })])
    const nota = screen.getAllByText('Las tareas completadas se borran solas 24 horas después de completarse.')
    expect(nota).toHaveLength(1)
    const col = screen.getByRole('heading', { name: 'Completadas' }).closest('section') as HTMLElement
    expect(col.contains(nota[0])).toBe(true)
  })
})
