import { afterEach, describe, expect, it, vi } from 'vitest'
import { describeOverdueAgo, formatDueDate, formatDueTime, formatTimeOfDay, isOverdue, isPastDue, toTimeKey } from './date'

describe('toTimeKey', () => {
  it('da HH:MM con ceros a la izquierda', () => {
    expect(toTimeKey(new Date(2026, 9, 25, 9, 5))).toBe('09:05')
    expect(toTimeKey(new Date(2026, 9, 25, 23, 59))).toBe('23:59')
    expect(toTimeKey(new Date(2026, 9, 25, 0, 0))).toBe('00:00')
  })
})

describe('isPastDue', () => {
  const TODAY = '2026-10-25'

  it('sin fecha nunca vence', () => {
    expect(isPastDue(null, null, TODAY, '23:59')).toBe(false)
  })

  it('un día anterior está vencido y uno posterior no, tenga hora o no', () => {
    expect(isPastDue('2026-10-24', null, TODAY, '00:00')).toBe(true)
    expect(isPastDue('2026-10-24', '23:59', TODAY, '00:00')).toBe(true)
    expect(isPastDue('2026-10-26', '00:00', TODAY, '23:59')).toBe(false)
  })

  it('hoy sin hora vence al final del día', () => {
    expect(isPastDue(TODAY, null, TODAY, '23:59')).toBe(false)
  })

  it('hoy con hora vence al pasar ese minuto', () => {
    expect(isPastDue(TODAY, '14:30', TODAY, '14:29')).toBe(false)
    expect(isPastDue(TODAY, '14:30', TODAY, '14:30')).toBe(false)
    expect(isPastDue(TODAY, '14:30', TODAY, '14:31')).toBe(true)
  })

  it('compara bien las horas de una cifra con las de dos', () => {
    // Como texto, '9:00' > '14:00'; por eso la API usa siempre HH:MM con ceros.
    expect(isPastDue(TODAY, '09:00', TODAY, '14:00')).toBe(true)
  })
})

describe('isOverdue', () => {
  const now = new Date(2026, 9, 25, 14, 30)

  it('una completada nunca está vencida', () => {
    expect(isOverdue('2026-01-01', true, null, now)).toBe(false)
  })

  it('usa la hora de la tarea y el reloj recibido', () => {
    expect(isOverdue('2026-10-25', false, '08:00', now)).toBe(true)
    expect(isOverdue('2026-10-25', false, null, now)).toBe(false)
  })
})

describe('formatDueTime', () => {
  it('muestra la hora o «Fin del día»', () => {
    expect(formatDueTime('21:00')).toBe('21:00')
    expect(formatDueTime(null)).toBe('Fin del día')
  })
})

describe('describeOverdueAgo', () => {
  it('cuenta los días de retraso', () => {
    expect(describeOverdueAgo('2026-10-25', '2026-10-25')).toBe('hoy')
    expect(describeOverdueAgo('2026-10-24', '2026-10-25')).toBe('hace 1 día')
    expect(describeOverdueAgo('2026-10-23', '2026-10-25')).toBe('hace 2 días')
  })

  it('cruza el cambio de mes', () => {
    expect(describeOverdueAgo('2026-10-30', '2026-11-02')).toBe('hace 3 días')
  })
})

describe('formatTimeOfDay', () => {
  it('24 h no cambia nada', () => {
    expect(formatTimeOfDay('21:00', '24h')).toBe('21:00')
  })

  it('12 h con AM/PM, incluida la medianoche y el mediodía', () => {
    expect(formatTimeOfDay('21:00', '12h')).toBe('9:00 PM')
    expect(formatTimeOfDay('09:05', '12h')).toBe('9:05 AM')
    expect(formatTimeOfDay('00:00', '12h')).toBe('12:00 AM')
    expect(formatTimeOfDay('12:30', '12h')).toBe('12:30 PM')
    expect(formatTimeOfDay('23:59', '12h')).toBe('11:59 PM')
  })
})

describe('formatDueDate', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('en el año actual muestra día y mes, sin año', () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 11, 13, 10, 0))
    expect(formatDueDate('2026-12-20')).toBe('20 dic')
    expect(formatDueDate('2026-12-14')).toBe('Mañana')
  })

  it('en otro año añade el año (auditoría A-09)', () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 11, 13, 10, 0))
    expect(formatDueDate('2028-02-29')).toBe('29 feb 2028')
    expect(formatDueDate('2025-10-30')).toBe('30 oct 2025')
  })
})
