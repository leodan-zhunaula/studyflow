import { describe, expect, it } from 'vitest'
import type { Task } from '../types'
import { getColumnId, getDefaultDueDate, getTaskMove, groupTasksByColumn } from './board'

// Fecha fija: los tests no deben depender del día en que se ejecutan.
const TODAY = '2026-10-25'

// Crea una tarea de prueba; `overrides` cambia solo los campos que interesan.
// `Partial<Task>` = un Task donde TODAS las propiedades son opcionales.
function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: 't1',
    title: 'Tarea',
    description: '',
    subjectId: 'web',
    priority: 'medium',
    dueDate: null,
    completed: false,
    source: 'manual',
    createdAt: '2026-10-01T10:00:00.000Z',
    updatedAt: '2026-10-01T10:00:00.000Z',
    ...overrides,
  }
}

describe('getColumnId', () => {
  it('clasifica por fecha las tareas pendientes', () => {
    expect(getColumnId(makeTask({ dueDate: '2026-10-24' }), TODAY)).toBe('overdue')
    expect(getColumnId(makeTask({ dueDate: TODAY }), TODAY)).toBe('today')
    expect(getColumnId(makeTask({ dueDate: '2026-10-26' }), TODAY)).toBe('upcoming')
    expect(getColumnId(makeTask({ dueDate: null }), TODAY)).toBe('noDate')
  })

  it('una tarea completada va a Completadas aunque esté vencida', () => {
    expect(getColumnId(makeTask({ dueDate: '2026-01-01', completed: true }), TODAY)).toBe('completed')
  })

  it('compara bien fechas de distinto mes y año', () => {
    expect(getColumnId(makeTask({ dueDate: '2026-09-30' }), TODAY)).toBe('overdue')
    expect(getColumnId(makeTask({ dueDate: '2027-01-01' }), TODAY)).toBe('upcoming')
  })
})

describe('groupTasksByColumn', () => {
  it('reparte las tareas y conserva el orden recibido', () => {
    const a = makeTask({ id: 'a', dueDate: TODAY })
    const b = makeTask({ id: 'b', completed: true })
    const c = makeTask({ id: 'c', dueDate: TODAY })
    const groups = groupTasksByColumn([a, b, c], TODAY)

    expect(groups.today.map((t) => t.id)).toEqual(['a', 'c'])
    expect(groups.completed.map((t) => t.id)).toEqual(['b'])
    expect(groups.overdue).toEqual([])
  })

  it('con lista vacía devuelve todas las columnas vacías', () => {
    const groups = groupTasksByColumn([], TODAY)
    expect(Object.values(groups).every((list) => list.length === 0)).toBe(true)
  })
})

describe('getTaskMove', () => {
  it('soltar en la misma columna no hace nada', () => {
    expect(getTaskMove(makeTask({ dueDate: TODAY }), 'today', TODAY)).toBeNull()
  })

  it('no permite mover a Vencidas', () => {
    expect(getTaskMove(makeTask({ dueDate: TODAY }), 'overdue', TODAY)).toBeNull()
  })

  it('mover a Completadas solo marca la tarea como hecha', () => {
    expect(getTaskMove(makeTask({ dueDate: '2026-10-20' }), 'completed', TODAY)).toEqual({ toggle: true })
  })

  it('mover una vencida a Hoy cambia su fecha a hoy', () => {
    expect(getTaskMove(makeTask({ dueDate: '2026-10-20' }), 'today', TODAY)).toEqual({
      toggle: false,
      dueDate: TODAY,
    })
  })

  it('mover de Completadas a Hoy la reabre y le pone fecha de hoy', () => {
    expect(getTaskMove(makeTask({ completed: true }), 'today', TODAY)).toEqual({
      toggle: true,
      dueDate: TODAY,
    })
  })

  it('mover a Sin fecha quita la fecha', () => {
    expect(getTaskMove(makeTask({ dueDate: TODAY }), 'noDate', TODAY)).toEqual({
      toggle: false,
      dueDate: null,
    })
  })

  it('mover a Próximas programa para mañana (cruzando de mes)', () => {
    expect(getTaskMove(makeTask({ dueDate: '2026-10-31' }), 'upcoming', '2026-10-31')).toEqual({
      toggle: false,
      dueDate: '2026-11-01',
    })
  })

  it('una completada con fecha futura conserva su fecha al volver a Próximas', () => {
    expect(getTaskMove(makeTask({ dueDate: '2026-11-10', completed: true }), 'upcoming', TODAY)).toEqual({
      toggle: true,
    })
  })
})

describe('getDefaultDueDate', () => {
  it('da la fecha adecuada a cada columna', () => {
    expect(getDefaultDueDate('today', TODAY)).toBe(TODAY)
    expect(getDefaultDueDate('upcoming', TODAY)).toBe('2026-10-26')
    expect(getDefaultDueDate('noDate', TODAY)).toBeNull()
  })
})
