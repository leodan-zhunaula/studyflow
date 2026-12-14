import { describe, expect, it } from 'vitest'
import type { Task } from '../types'
import { getColumnId, getDefaultDueDate, getTaskMove, groupTasksByColumn } from './board'

// Fecha fija: los tests no deben depender del día en que se ejecutan.
const TODAY = '2026-10-25'
const NOW = '14:30' // hora «actual» de los tests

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
    dueTime: null,
    completed: false,
    source: 'manual',
    linkedToMoodle: false,
    moodleUpdatedAt: null,
    externalUrl: null,
    createdAt: '2026-10-01T10:00:00.000Z',
    updatedAt: '2026-10-01T10:00:00.000Z',
    ...overrides,
  }
}

describe('getColumnId', () => {
  it('clasifica por fecha las tareas pendientes', () => {
    expect(getColumnId(makeTask({ dueDate: '2026-10-24' }), TODAY, NOW)).toBe('overdue')
    expect(getColumnId(makeTask({ dueDate: TODAY }), TODAY, NOW)).toBe('today')
    expect(getColumnId(makeTask({ dueDate: '2026-10-26' }), TODAY, NOW)).toBe('upcoming')
    expect(getColumnId(makeTask({ dueDate: null }), TODAY, NOW)).toBe('noDate')
  })

  it('una tarea completada va a Completadas aunque esté vencida', () => {
    expect(getColumnId(makeTask({ dueDate: '2026-01-01', completed: true }), TODAY, NOW)).toBe('completed')
  })

  it('una tarea de hoy sin hora vence al final del día: sigue en Hoy', () => {
    expect(getColumnId(makeTask({ dueDate: TODAY, dueTime: null }), TODAY, '23:58')).toBe('today')
  })

  it('una tarea de hoy con hora ya pasada está vencida; con hora futura, no', () => {
    expect(getColumnId(makeTask({ dueDate: TODAY, dueTime: '08:00' }), TODAY, NOW)).toBe('overdue')
    expect(getColumnId(makeTask({ dueDate: TODAY, dueTime: '21:00' }), TODAY, NOW)).toBe('today')
  })

  it('a la hora exacta todavía no está vencida', () => {
    expect(getColumnId(makeTask({ dueDate: TODAY, dueTime: NOW }), TODAY, NOW)).toBe('today')
  })

  it('compara bien fechas de distinto mes y año', () => {
    expect(getColumnId(makeTask({ dueDate: '2026-09-30' }), TODAY, NOW)).toBe('overdue')
    expect(getColumnId(makeTask({ dueDate: '2027-01-01' }), TODAY, NOW)).toBe('upcoming')
  })
})

describe('groupTasksByColumn', () => {
  it('reparte las tareas y conserva el orden recibido', () => {
    const a = makeTask({ id: 'a', dueDate: TODAY })
    const b = makeTask({ id: 'b', completed: true })
    const c = makeTask({ id: 'c', dueDate: TODAY })
    const groups = groupTasksByColumn([a, b, c], TODAY, NOW)

    expect(groups.today.map((t) => t.id)).toEqual(['a', 'c'])
    expect(groups.completed.map((t) => t.id)).toEqual(['b'])
    expect(groups.overdue).toEqual([])
  })

  it('con lista vacía devuelve todas las columnas vacías', () => {
    const groups = groupTasksByColumn([], TODAY, NOW)
    expect(Object.values(groups).every((list) => list.length === 0)).toBe(true)
  })
})

describe('getTaskMove', () => {
  it('soltar en la misma columna no hace nada', () => {
    expect(getTaskMove(makeTask({ dueDate: TODAY }), 'today', TODAY, NOW)).toBeNull()
  })

  it('no permite mover a Vencidas', () => {
    expect(getTaskMove(makeTask({ dueDate: TODAY }), 'overdue', TODAY, NOW)).toBeNull()
  })

  it('mover a Completadas solo marca la tarea como hecha', () => {
    expect(getTaskMove(makeTask({ dueDate: '2026-10-20' }), 'completed', TODAY, NOW)).toEqual({ toggle: true })
  })

  it('mover una vencida a Hoy cambia su fecha a hoy', () => {
    expect(getTaskMove(makeTask({ dueDate: '2026-10-20' }), 'today', TODAY, NOW)).toEqual({
      toggle: false,
      dueDate: TODAY,
    })
  })

  it('mover de Completadas a Hoy la reabre y le pone fecha de hoy', () => {
    expect(getTaskMove(makeTask({ completed: true }), 'today', TODAY, NOW)).toEqual({
      toggle: true,
      dueDate: TODAY,
    })
  })

  it('mover a Sin fecha quita la fecha', () => {
    expect(getTaskMove(makeTask({ dueDate: TODAY }), 'noDate', TODAY, NOW)).toEqual({
      toggle: false,
      dueDate: null,
      dueTime: null, // sin fecha tampoco puede haber hora
    })
  })

  it('mover a Hoy conserva la hora si todavía no pasó', () => {
    const move = getTaskMove(makeTask({ dueDate: '2026-10-30', dueTime: '21:00' }), 'today', TODAY, NOW)
    expect(move).toEqual({ toggle: false, dueDate: TODAY })
  })

  it('mover a Hoy quita la hora si ya pasó (si no, acabaría en Vencidas)', () => {
    const move = getTaskMove(makeTask({ dueDate: '2026-10-30', dueTime: '08:00' }), 'today', TODAY, NOW)
    expect(move).toEqual({ toggle: false, dueDate: TODAY, dueTime: null })
  })

  it('mover a Próximas programa para mañana (cruzando de mes)', () => {
    expect(getTaskMove(makeTask({ dueDate: '2026-10-31' }), 'upcoming', '2026-10-31', NOW)).toEqual({
      toggle: false,
      dueDate: '2026-11-01',
    })
  })

  it('una completada con fecha futura conserva su fecha al volver a Próximas', () => {
    expect(getTaskMove(makeTask({ dueDate: '2026-11-10', completed: true }), 'upcoming', TODAY, NOW)).toEqual({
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
