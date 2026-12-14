import { describe, expect, it } from 'vitest'
import type { DueAt } from './ical.parser.js'
import { DEFAULT_TIMEZONE, isValidTimeZone, resolveDue } from './moodle.time.js'

const instant = (iso: string): DueAt => ({ kind: 'instant', instant: iso })

describe('resolveDue (CP-007)', () => {
  it('«04:59 UTC» del 31 es las 23:59 del 30 en Guayaquil (UTC−5): el DÍA cambia', () => {
    expect(resolveDue(instant('2026-10-31T04:59:00.000Z'), 'America/Guayaquil')).toEqual({ dueDate: '2026-10-30', dueTime: '23:59' })
  })

  it('la misma hora se lee distinto según la zona del estudiante', () => {
    const due = instant('2026-10-31T04:59:00.000Z')
    expect(resolveDue(due, 'UTC')).toEqual({ dueDate: '2026-10-31', dueTime: '04:59' })
    expect(resolveDue(due, 'Asia/Tokyo')).toEqual({ dueDate: '2026-10-31', dueTime: '13:59' }) // UTC+9
    expect(resolveDue(due, 'America/Bogota')).toEqual({ dueDate: '2026-10-30', dueTime: '23:59' }) // UTC−5
    expect(resolveDue(due, 'America/Los_Angeles')).toEqual({ dueDate: '2026-10-30', dueTime: '21:59' }) // verano (UTC−7)
  })

  it('respeta el horario de verano: la misma hora de pared en invierno y en verano', () => {
    expect(resolveDue(instant('2026-01-15T17:00:00.000Z'), 'America/New_York')).toEqual({ dueDate: '2026-01-15', dueTime: '12:00' }) // UTC−5
    expect(resolveDue(instant('2026-07-15T16:00:00.000Z'), 'America/New_York')).toEqual({ dueDate: '2026-07-15', dueTime: '12:00' }) // UTC−4
  })

  it('la medianoche sale como 00:00 (nunca «24:00»)', () => {
    expect(resolveDue(instant('2026-11-01T05:00:00.000Z'), 'America/Guayaquil')).toEqual({ dueDate: '2026-11-01', dueTime: '00:00' })
  })

  it('un minuto antes de la medianoche sigue en el día anterior', () => {
    expect(resolveDue(instant('2026-11-01T04:59:00.000Z'), 'America/Guayaquil')).toEqual({ dueDate: '2026-10-31', dueTime: '23:59' })
  })

  it('los segundos se descartan (23:59:59 → 23:59)', () => {
    expect(resolveDue(instant('2026-10-31T04:59:59.000Z'), 'America/Guayaquil').dueTime).toBe('23:59')
  })

  it('cruza el fin de año y el 29 de febrero', () => {
    expect(resolveDue(instant('2027-01-01T03:30:00.000Z'), 'America/Guayaquil')).toEqual({ dueDate: '2026-12-31', dueTime: '22:30' })
    expect(resolveDue(instant('2028-03-01T04:59:00.000Z'), 'America/Guayaquil')).toEqual({ dueDate: '2028-02-29', dueTime: '23:59' })
  })

  it('un día completo no trae hora y no cambia de día por la zona', () => {
    expect(resolveDue({ kind: 'date', date: '2026-11-12' }, 'Asia/Tokyo')).toEqual({ dueDate: '2026-11-12', dueTime: null })
    expect(resolveDue({ kind: 'date', date: '2026-11-12' }, 'America/Los_Angeles')).toEqual({ dueDate: '2026-11-12', dueTime: null })
  })

  it('una hora «flotante» se lee tal cual, sin convertir', () => {
    expect(resolveDue({ kind: 'floating', date: '2026-10-30', time: '22:50' }, 'Asia/Tokyo')).toEqual({ dueDate: '2026-10-30', dueTime: '22:50' })
  })

  it('sin vencimiento: sin fecha y sin hora', () => {
    expect(resolveDue(null)).toEqual({ dueDate: null, dueTime: null })
  })

  it('una zona inválida cae en la de por defecto en vez de fallar', () => {
    expect(resolveDue(instant('2026-10-31T04:59:00.000Z'), 'No/Existe')).toEqual(resolveDue(instant('2026-10-31T04:59:00.000Z'), DEFAULT_TIMEZONE))
    expect(resolveDue(instant('2026-10-31T04:59:00.000Z'), '')).toEqual({ dueDate: '2026-10-30', dueTime: '23:59' })
  })

  it('isValidTimeZone distingue zonas reales de texto inventado', () => {
    expect(isValidTimeZone('America/Guayaquil')).toBe(true)
    expect(isValidTimeZone('UTC')).toBe(true)
    expect(isValidTimeZone('Marte/Olympus')).toBe(false)
    expect(isValidTimeZone('')).toBe(false)
  })
})
