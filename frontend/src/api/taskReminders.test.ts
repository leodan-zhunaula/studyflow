// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import type { Task } from '../types'
import { forgetReminder, loadReminder, saveReminder } from './taskReminders'

afterEach(() => localStorage.clear())
const task = { id: 't1' } as Task

describe('recordatorio por tarea mientras el backend no lo recibe', () => {
  it('sin nada guardado usa el general', () => {
    expect(loadReminder(task)).toEqual({ kind: 'default' })
  })

  it('guarda por tarea y no manda campos al PUT (el backend los ignoraría)', () => {
    const extra = saveReminder('t1', { kind: 'offset', minutes: [60] })
    expect(extra).toEqual({})
    expect(loadReminder(task)).toEqual({ kind: 'offset', minutes: [60] })
    expect(loadReminder({ id: 'otra' } as Task)).toEqual({ kind: 'default' })
  })

  it('volver a «usar el general» borra la entrada', () => {
    saveReminder('t1', { kind: 'none' })
    saveReminder('t1', { kind: 'default' })
    expect(localStorage.getItem('studyflow.taskReminders')).toBe('{}')
  })

  it('al borrar la tarea se olvida su recordatorio', () => {
    saveReminder('t1', { kind: 'none' })
    forgetReminder('t1')
    expect(loadReminder(task)).toEqual({ kind: 'default' })
  })

  it('un valor corrupto en el almacenamiento no rompe nada', () => {
    localStorage.setItem('studyflow.taskReminders', '{no es json')
    expect(loadReminder(task)).toEqual({ kind: 'default' })
  })
})
