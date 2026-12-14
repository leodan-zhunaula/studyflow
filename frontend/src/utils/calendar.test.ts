import { describe, expect, it } from 'vitest'
import type { Task } from '../types'
import { buildMonthGrid, formatMonthTitle, groupTasksByDate } from './calendar'
import { addDays, toDateKey } from './date'

describe('buildMonthGrid', () => {
  it('siempre devuelve 6 semanas completas (42 días)', () => {
    expect(buildMonthGrid(2026, 9)).toHaveLength(42)
    expect(buildMonthGrid(2026, 1)).toHaveLength(42) // febrero
  })

  it('empieza en lunes con relleno del mes anterior', () => {
    // El 1 de octubre de 2026 es jueves → 3 días de relleno (lun 28, mar 29, mié 30 sep).
    const grid = buildMonthGrid(2026, 9)
    expect(grid[0]).toEqual({ key: '2026-09-28', day: 28, inMonth: false })
    expect(grid[3]).toEqual({ key: '2026-10-01', day: 1, inMonth: true })
  })

  it('si el mes empieza en lunes no hay relleno inicial', () => {
    // El 1 de junio de 2026 es lunes.
    expect(buildMonthGrid(2026, 5)[0]).toEqual({ key: '2026-06-01', day: 1, inMonth: true })
  })

  it('cruza bien el cambio de año', () => {
    const grid = buildMonthGrid(2026, 11) // diciembre
    expect(grid.at(-1)?.key.startsWith('2027-01')).toBe(true)
  })

  it('incluye el 29 de febrero en año bisiesto', () => {
    const grid = buildMonthGrid(2028, 1)
    expect(grid.some((d) => d.key === '2028-02-29' && d.inMonth)).toBe(true)
  })
})

describe('groupTasksByDate', () => {
  const base = {
    title: 'T',
    description: '',
    subjectId: 'web',
    priority: 'low' as const,
    dueTime: null,
    completed: false,
    source: 'manual' as const,
    linkedToMoodle: false,
    moodleUpdatedAt: null,
    externalUrl: null,
    createdAt: '',
    updatedAt: '',
  }

  it('agrupa por fecha e ignora las tareas sin fecha', () => {
    const tasks: Task[] = [
      { ...base, id: 'a', dueDate: '2026-10-25' },
      { ...base, id: 'b', dueDate: null },
      { ...base, id: 'c', dueDate: '2026-10-25' },
      { ...base, id: 'd', dueDate: '2026-10-30' },
    ]
    const groups = groupTasksByDate(tasks)
    expect(groups['2026-10-25'].map((t) => t.id)).toEqual(['a', 'c'])
    expect(groups['2026-10-30']).toHaveLength(1)
    expect(Object.keys(groups)).toHaveLength(2)
  })
})

describe('utilidades de fecha', () => {
  it('toDateKey usa la hora local con ceros a la izquierda', () => {
    expect(toDateKey(new Date(2026, 0, 5, 23, 30))).toBe('2026-01-05')
  })

  it('addDays cruza meses y años en ambos sentidos', () => {
    expect(addDays('2026-10-31', 1)).toBe('2026-11-01')
    expect(addDays('2027-01-01', -1)).toBe('2026-12-31')
  })

  it('formatMonthTitle da "Octubre 2026"', () => {
    expect(formatMonthTitle(2026, 9)).toBe('Octubre 2026')
  })
})
