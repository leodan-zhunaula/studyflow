// Pruebas PURAS de las reglas del hito (sin HTTP ni base de datos): zona horaria, recordatorios,
// descripción y plazo de 24 h. Cada regla con su borde.
import { describe, expect, it } from 'vitest'
import { COMPLETED_RETENTION_MS, completionPatch, isExpiredCompleted, purgeCutoff } from './completion.rules.js'
import { DESCRIPTION_MAX_LENGTH, descriptionExceedsLimit } from './description.rules.js'
import { deadlineOf, parseInstant, REMINDER_MAX_MINUTES, validateReminderAt, validateReminders } from './reminder.rules.js'
import { zonedDateTimeToInstant } from './zoned.time.js'

const GYE = 'America/Guayaquil' // UTC−5, sin horario de verano

describe('zonedDateTimeToInstant (sin desfase de zona)', () => {
  it('23:59 en Guayaquil es 04:59 UTC del día siguiente', () => {
    expect(zonedDateTimeToInstant('2026-12-20', '23:59', GYE).toISOString()).toBe('2026-12-21T04:59:00.000Z')
  })
  it('UTC es la identidad', () => {
    expect(zonedDateTimeToInstant('2026-12-20', '10:30', 'UTC').toISOString()).toBe('2026-12-20T10:30:00.000Z')
  })
  it('zona con horario de verano (Nueva York): enero −5, julio −4', () => {
    expect(zonedDateTimeToInstant('2026-01-15', '12:00', 'America/New_York').toISOString()).toBe('2026-01-15T17:00:00.000Z')
    expect(zonedDateTimeToInstant('2026-07-15', '12:00', 'America/New_York').toISOString()).toBe('2026-07-15T16:00:00.000Z')
  })
  it('zona con medio huso (India, +5:30)', () => {
    expect(zonedDateTimeToInstant('2026-12-20', '12:00', 'Asia/Kolkata').toISOString()).toBe('2026-12-20T06:30:00.000Z')
  })
})

describe('parseInstant', () => {
  it.each([
    ['2026-12-20T20:00:00Z', '2026-12-20T20:00:00.000Z'],
    ['2026-12-20T20:00:00-05:00', '2026-12-21T01:00:00.000Z'],
    ['2026-12-20T20:00Z', '2026-12-20T20:00:00.000Z'],
    ['2026-12-20T20:00:00.123+02:00', '2026-12-20T18:00:00.123Z'],
  ])('acepta %s', (input, iso) => expect(parseInstant(input)?.toISOString()).toBe(iso))

  it.each([['2026-12-20T20:00:00'], ['2026-12-20'], ['2026-02-31T10:00:00Z'], ['2026-13-01T10:00:00Z'], ['2026-12-20T25:00:00Z'], ['mañana'], [''], [20261220], [null]])(
    'rechaza %j (sin zona, inexistente o no es texto)',
    (input) => expect(parseInstant(input)).toBeNull(),
  )
})

describe('validateReminders (CP-010: hasta 6 meses)', () => {
  it('null, [] y presets válidos', () => {
    expect(validateReminders(null)).toEqual({ ok: true, value: null })
    expect(validateReminders([])).toEqual({ ok: true, value: [] })
    expect(validateReminders([60, 1440, 2880])).toEqual({ ok: true, value: [60, 1440, 2880] })
  })
  it('el tope de 6 meses es válido y un minuto más no', () => {
    expect(validateReminders([REMINDER_MAX_MINUTES]).ok).toBe(true)
    expect(validateReminders([REMINDER_MAX_MINUTES + 1]).ok).toBe(false)
  })
  it.each([[[0]], [[-5]], [[1.5]], [['60']], [[null]], ['60'], [{}]])('rechaza %j', (v) => expect(validateReminders(v).ok).toBe(false))
  it('máximo 10 valores', () => {
    expect(validateReminders(Array.from({ length: 10 }, (_, i) => i + 1)).ok).toBe(true)
    expect(validateReminders(Array.from({ length: 11 }, (_, i) => i + 1)).ok).toBe(false)
  })
})

describe('validateReminderAt: createdAt <= reminderAt <= fecha límite', () => {
  const ctx = { createdAt: '2026-12-10T15:00:00.000Z', dueDate: '2026-12-20', dueTime: null, timeZone: GYE }
  // Límite = 20-dic 23:59 Guayaquil = 21-dic 04:59 UTC.
  it('null siempre vale', () => expect(validateReminderAt(null, ctx)).toEqual({ ok: true, value: null }))
  it('dentro del rango: se normaliza a UTC', () => {
    expect(validateReminderAt('2026-12-15T20:00:00-05:00', ctx)).toEqual({ ok: true, value: '2026-12-16T01:00:00.000Z' })
  })
  it('bordes inclusivos: justo createdAt y justo el límite', () => {
    expect(validateReminderAt('2026-12-10T15:00:00Z', ctx).ok).toBe(true)
    expect(validateReminderAt('2026-12-21T04:59:00Z', ctx).ok).toBe(true)
  })
  it('un segundo antes de createdAt → rechazado', () => {
    const r = validateReminderAt('2026-12-10T14:59:59Z', ctx)
    expect(r.ok).toBe(false)
    expect(!r.ok && r.message).toMatch(/anterior a la creación/)
  })
  it('un minuto después del límite → rechazado', () => {
    const r = validateReminderAt('2026-12-21T05:00:00Z', ctx)
    expect(r.ok).toBe(false)
    expect(!r.ok && r.message).toMatch(/posterior a la fecha límite/)
  })
  it('con hora de entrega, el límite es esa hora', () => {
    const withTime = { ...ctx, dueTime: '08:00' } // 08:00 Guayaquil = 13:00 UTC del 20
    expect(validateReminderAt('2026-12-20T13:00:00Z', withTime).ok).toBe(true)
    expect(validateReminderAt('2026-12-20T13:01:00Z', withTime).ok).toBe(false)
  })
  it('la zona decide: la misma hora de pared es otro instante en otra zona', () => {
    const utc = { ...ctx, timeZone: 'UTC' } // límite = 20-dic 23:59 UTC
    expect(validateReminderAt('2026-12-21T04:00:00Z', utc).ok).toBe(false)
    expect(validateReminderAt('2026-12-21T04:00:00Z', ctx).ok).toBe(true)
  })
  it('sin fecha límite solo manda createdAt (y 6 meses)', () => {
    const open = { ...ctx, dueDate: null, dueTime: null }
    expect(validateReminderAt('2027-03-01T00:00:00Z', open).ok).toBe(true)
    expect(validateReminderAt('2026-12-10T14:00:00Z', open).ok).toBe(false)
    expect(validateReminderAt('2027-08-01T00:00:00Z', open).ok).toBe(false) // > 6 meses
  })
  it('sin zona o con formato raro → rechazado', () => {
    expect(validateReminderAt('2026-12-15T20:00:00', ctx).ok).toBe(false)
    expect(validateReminderAt(12345, ctx).ok).toBe(false)
  })
})

describe('deadlineOf', () => {
  it('sin fecha no hay límite', () => expect(deadlineOf(null, '10:00', GYE)).toBeNull())
})

describe('descriptionExceedsLimit (Q-05: 3 000, solo lo que escribe la persona)', () => {
  it('3 000 pasa, 3 001 no (al crear)', () => {
    expect(descriptionExceedsLimit('x'.repeat(DESCRIPTION_MAX_LENGTH))).toBe(false)
    expect(descriptionExceedsLimit('x'.repeat(DESCRIPTION_MAX_LENGTH + 1))).toBe(true)
  })
  it('editar OTRO campo de una tarea con descripción larga no falla (misma descripción)', () => {
    const long = 'x'.repeat(5000)
    expect(descriptionExceedsLimit(long, long)).toBe(false)
  })
  it('cambiar la descripción a otra larga sí falla; acortarla a ≤ 3 000 pasa', () => {
    const long = 'x'.repeat(5000)
    expect(descriptionExceedsLimit('y'.repeat(4000), long)).toBe(true)
    expect(descriptionExceedsLimit('corta', long)).toBe(false)
  })
})

describe('completion.rules: 24 h desde completedAt', () => {
  const now = new Date('2026-12-17T12:00:00.000Z')
  it('marcar completada fija completedAt = ahora; desmarcar lo borra', () => {
    expect(completionPatch(false, true, now)).toEqual({ completed: true, completedAt: now.toISOString() })
    expect(completionPatch(true, false, now)).toEqual({ completed: false, completedAt: null })
  })
  it('marcar una ya completada NO mueve completedAt', () => {
    expect(completionPatch(true, true, now)).toEqual({ completed: true })
  })
  it('el corte es ahora − 24 h', () => expect(now.getTime() - purgeCutoff(now).getTime()).toBe(COMPLETED_RETENTION_MS))
  it('borde exacto: 24 h justas NO caduca; 24 h + 1 ms sí', () => {
    const exactly = new Date(now.getTime() - COMPLETED_RETENTION_MS).toISOString()
    const over = new Date(now.getTime() - COMPLETED_RETENTION_MS - 1).toISOString()
    expect(isExpiredCompleted(exactly, now)).toBe(false)
    expect(isExpiredCompleted(over, now)).toBe(true)
  })
  it('sin completedAt nunca caduca', () => expect(isExpiredCompleted(null, now)).toBe(false))
})
