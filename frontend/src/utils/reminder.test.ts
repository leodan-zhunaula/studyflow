import { describe, expect, it } from 'vitest'
import { addDays } from './date'
import { defaultCustomReminder, describeCustomHeader, describeReminderValue, reminderAfterDue, reminderFromTask, reminderIssue, reminderIssueMessage, reminderToPayload } from './reminder'

describe('reminderToPayload (contrato § 2.1)', () => {
  it('«usar el general» = reminders null', () => {
    expect(reminderToPayload({ kind: 'default' })).toEqual({ reminders: null, reminderAt: null })
  })
  it('sin recordatorio = lista vacía (no null: null significa «usar el general»)', () => {
    expect(reminderToPayload({ kind: 'none' })).toEqual({ reminders: [], reminderAt: null })
  })
  it('un preset viaja como minutos', () => {
    expect(reminderToPayload({ kind: 'offset', minutes: [60] })).toEqual({ reminders: [60], reminderAt: null })
  })
  it('personalizado viaja como reminderAt ISO y deja reminders en null', () => {
    const p = reminderToPayload({ kind: 'custom', date: '2026-12-11', time: '20:00' })
    expect(p.reminders).toBeNull()
    expect(new Date(p.reminderAt as string).getHours()).toBe(20)
  })
})

describe('reminderFromTask (ida y vuelta)', () => {
  it('lo que sale vuelve igual', () => {
    for (const v of [
      { kind: 'default' as const },
      { kind: 'none' as const },
      { kind: 'offset' as const, minutes: [1440] },
      { kind: 'custom' as const, date: '2026-12-11', time: '20:00' },
    ]) {
      expect(reminderFromTask(reminderToPayload(v))).toEqual(v)
    }
  })
  it('una tarea sin los campos usa el general', () => {
    expect(reminderFromTask({})).toEqual({ kind: 'default' })
  })
})

describe('describeReminderValue', () => {
  it('nombra cada forma', () => {
    expect(describeReminderValue({ kind: 'default' }, '1 día antes · 20:00')).toBe('1 día antes · 20:00')
    expect(describeReminderValue({ kind: 'none' }, 'x')).toBe('Sin recordatorio')
    expect(describeReminderValue({ kind: 'offset', minutes: [60] }, 'x')).toBe('1 hora antes')
    expect(describeReminderValue({ kind: 'offset', minutes: [2880] }, 'x')).toBe('2 días antes')
    expect(describeReminderValue({ kind: 'offset', minutes: [30] }, 'x')).toBe('30 min antes')
    expect(describeReminderValue({ kind: 'custom', date: '2026-12-11', time: '20:00' }, 'x')).toBe('Vie 11 dic · 20:00')
  })
  it('la cabecera del selector (pantalla 60)', () => {
    expect(describeCustomHeader('2026-12-11', '20:00')).toBe('Avisarme el vie 11 dic · 20:00')
  })
})

describe('reminderAfterDue', () => {
  it('un aviso posterior a la entrega se rechaza; uno anterior o igual, no', () => {
    const custom = (date: string, time: string) => ({ kind: 'custom' as const, date, time })
    expect(reminderAfterDue(custom('2026-12-12', '10:00'), '2026-12-11', null)).toBe(true)
    expect(reminderAfterDue(custom('2026-12-11', '23:59'), '2026-12-11', null)).toBe(false) // sin hora vence a las 23:59
    expect(reminderAfterDue(custom('2026-12-11', '20:30'), '2026-12-11', '20:00')).toBe(true)
    expect(reminderAfterDue(custom('2026-12-10', '20:00'), '2026-12-11', '20:00')).toBe(false)
  })
  it('sin fecha límite o con otra forma de aviso no hay nada que comparar', () => {
    expect(reminderAfterDue({ kind: 'custom', date: '2030-01-01', time: '10:00' }, null, null)).toBe(false)
    expect(reminderAfterDue({ kind: 'offset', minutes: [60] }, '2026-12-11', null)).toBe(false)
  })
})

describe('defaultCustomReminder', () => {
  it('el día anterior a la entrega a las 20:00; sin entrega, hoy', () => {
    const prev = (k: string) => addDays(k, -1)
    expect(defaultCustomReminder('2026-12-11', '2026-12-01', prev)).toEqual({ kind: 'custom', date: '2026-12-10', time: '20:00' })
    expect(defaultCustomReminder(null, '2026-12-01', prev)).toEqual({ kind: 'custom', date: '2026-12-01', time: '20:00' })
  })
})

describe('reminderIssue (CP-010 + regla de Leo: entre la creación y la fecha límite)', () => {
  // `createdAt` se arma con hora local para que la prueba no dependa de la zona de la máquina.
  const created = new Date('2026-12-20T09:30:45').toISOString()
  const lim = { createdAt: created, dueDate: '2026-12-28', dueTime: null }
  const custom = (date: string, time: string) => ({ kind: 'custom' as const, date, time })

  it('un aviso anterior a la creación es inválido (llegó el 20, aviso el 17)', () => {
    expect(reminderIssue(custom('2026-12-17', '20:00'), lim)).toBe('beforeCreated')
    expect(reminderIssue(custom('2026-12-20', '09:29'), lim)).toBe('beforeCreated')
  })
  it('el mismo minuto de creación y los posteriores son válidos', () => {
    expect(reminderIssue(custom('2026-12-20', '09:30'), lim)).toBeNull() // los segundos de createdAt no cuentan
    expect(reminderIssue(custom('2026-12-21', '08:00'), lim)).toBeNull()
  })
  it('un aviso posterior a la fecha límite es inválido; el límite exacto vale', () => {
    expect(reminderIssue(custom('2026-12-29', '08:00'), lim)).toBe('afterDue')
    expect(reminderIssue(custom('2026-12-28', '23:59'), lim)).toBeNull() // sin hora vence a las 23:59
    expect(reminderIssue(custom('2026-12-28', '20:30'), { ...lim, dueTime: '20:00' })).toBe('afterDue')
  })
  it('sin fecha límite solo importa la creación', () => {
    expect(reminderIssue(custom('2027-06-01', '10:00'), { ...lim, dueDate: null })).toBeNull()
    expect(reminderIssue(custom('2026-12-17', '10:00'), { ...lim, dueDate: null })).toBe('beforeCreated')
  })
  it('sin createdAt (tarea sin guardar) no se compara con la creación', () => {
    expect(reminderIssue(custom('2020-01-01', '10:00'), { ...lim, createdAt: null })).toBeNull()
  })
  it('si fallan las dos reglas gana «antes de crear» (se corrige primero)', () => {
    expect(reminderIssue(custom('2026-12-10', '10:00'), { createdAt: created, dueDate: '2026-12-05', dueTime: null })).toBe('beforeCreated')
  })
  it('los demás tipos de aviso nunca son inválidos', () => {
    expect(reminderIssue({ kind: 'default' }, lim)).toBeNull()
    expect(reminderIssue({ kind: 'none' }, lim)).toBeNull()
    expect(reminderIssue({ kind: 'offset', minutes: [60] }, lim)).toBeNull()
  })
  it('cada motivo tiene su mensaje', () => {
    expect(reminderIssueMessage(null)).toBe('')
    expect(reminderIssueMessage('beforeCreated')).toMatch(/anterior/)
    expect(reminderIssueMessage('afterDue')).toMatch(/posterior/)
  })
})
