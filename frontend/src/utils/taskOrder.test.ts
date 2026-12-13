import { describe, expect, it } from 'vitest'
import { compareByDue } from './taskOrder'

const t = (dueDate: string | null, dueTime: string | null = null) => ({ dueDate, dueTime })

describe('compareByDue', () => {
  it('ordena por fecha y deja las tareas sin fecha al final', () => {
    const sorted = [t(null), t('2026-11-02'), t('2026-10-30')].sort(compareByDue)
    expect(sorted.map((x) => x.dueDate)).toEqual(['2026-10-30', '2026-11-02', null])
  })

  it('en el mismo día ordena por hora', () => {
    const sorted = [t('2026-10-30', '21:00'), t('2026-10-30', '08:30')].sort(compareByDue)
    expect(sorted.map((x) => x.dueTime)).toEqual(['08:30', '21:00'])
  })

  it('en el mismo día, sin hora (fin del día) va después de las que tienen hora', () => {
    const sorted = [t('2026-10-30'), t('2026-10-30', '23:00')].sort(compareByDue)
    expect(sorted.map((x) => x.dueTime)).toEqual(['23:00', null])
  })

  it('dos tareas iguales empatan', () => {
    expect(compareByDue(t('2026-10-30', '10:00'), t('2026-10-30', '10:00'))).toBe(0)
    expect(compareByDue(t(null), t(null))).toBe(0)
  })
})
