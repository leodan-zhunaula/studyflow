// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import type { Task } from '../types'
import { forgetReminder, loadReminder, saveReminder } from './taskReminders'

afterEach(() => localStorage.clear())

describe('recordatorio por tarea, integrado con el backend (CP-010)', () => {
  it('sin los campos en la tarea usa el general', () => {
    expect(loadReminder({ id: 't1' } as Task)).toEqual({ kind: 'default' })
  })

  it('lee el recordatorio de la propia tarea que devolvió la API', () => {
    expect(loadReminder({ id: 't1', reminders: [60], reminderAt: null } as Task)).toEqual({ kind: 'offset', minutes: [60] })
    expect(loadReminder({ id: 't1', reminders: [], reminderAt: null } as unknown as Task)).toEqual({ kind: 'none' })
  })

  it('guardar devuelve los campos para el PUT y NO escribe en el navegador', () => {
    expect(saveReminder('t1', { kind: 'offset', minutes: [60] })).toEqual({ reminders: [60], reminderAt: null })
    expect(saveReminder('t1', { kind: 'none' })).toEqual({ reminders: [], reminderAt: null })
    expect(saveReminder('t1', { kind: 'default' })).toEqual({ reminders: null, reminderAt: null })
    expect(localStorage.getItem('studyflow.taskReminders')).toBeNull()
  })

  it('un aviso personalizado viaja como reminderAt ISO con zona (Z)', () => {
    const extra = saveReminder('t1', { kind: 'custom', date: '2026-12-19', time: '20:00' })
    expect(extra.reminders).toBeNull()
    expect(extra.reminderAt).toMatch(/Z$/)
  })

  it('un valor viejo en el almacenamiento del navegador se ignora', () => {
    localStorage.setItem('studyflow.taskReminders', JSON.stringify({ t1: { kind: 'none' } }))
    expect(loadReminder({ id: 't1' } as Task)).toEqual({ kind: 'default' })
  })

  it('olvidar al borrar la tarea no toca el almacenamiento (no hay nada local que limpiar)', () => {
    localStorage.setItem('studyflow.taskReminders', '{}')
    forgetReminder('t1')
    expect(localStorage.getItem('studyflow.taskReminders')).toBe('{}')
  })
})
