import { describe, expect, it } from 'vitest'
import type { Subject, Task } from '../types'
import { computeHistoricProgress, computeHomeStats, countDueThisWeek, describeHomeSubtitle, subjectProgress, upcomingDeliveries } from './home'

function task(id: string, over: Partial<Task> = {}): Task {
  return {
    id, title: id, description: '', subjectId: null, priority: 'medium', dueDate: null, dueTime: null, completed: false,
    source: 'manual', linkedToMoodle: false, moodleUpdatedAt: null, externalUrl: null, createdAt: '2026-12-01T00:00:00Z', updatedAt: '2026-12-01T00:00:00Z',
    ...over,
  } as Task
}
const TODAY = '2026-12-12'

describe('computeHomeStats', () => {
  it('cuenta total, pendientes, vencidas y el porcentaje completado', () => {
    const tasks = [
      task('a', { dueDate: '2026-12-10' }), // vencida
      task('b', { dueDate: '2026-12-20' }),
      task('c', { completed: true }),
      task('d', { completed: true, dueDate: '2026-12-01' }), // completada: no cuenta como vencida
    ]
    expect(computeHomeStats(tasks, TODAY, '10:00')).toEqual({ total: 4, pending: 2, overdue: 1, completed: 2, completedPercent: 50 })
  })
  it('sin tareas no divide entre cero', () => {
    expect(computeHomeStats([], TODAY, '10:00').completedPercent).toBe(0)
  })
})

describe('upcomingDeliveries', () => {
  it('ordena por fecha, excluye completadas y sin fecha, y respeta el límite', () => {
    const tasks = [task('late', { dueDate: '2026-12-30' }), task('soon', { dueDate: '2026-12-13' }), task('done', { dueDate: '2026-12-12', completed: true }), task('none'), task('past', { dueDate: '2026-12-01' })]
    expect(upcomingDeliveries(tasks, 2).map((t) => t.id)).toEqual(['past', 'soon'])
  })
})

describe('countDueThisWeek', () => {
  it('cuenta pendientes de hoy a hoy+6', () => {
    const tasks = [task('a', { dueDate: '2026-12-12' }), task('b', { dueDate: '2026-12-18' }), task('c', { dueDate: '2026-12-19' }), task('d', { dueDate: '2026-12-11' }), task('e', { dueDate: '2026-12-13', completed: true })]
    expect(countDueThisWeek(tasks, TODAY)).toBe(2)
  })
})

describe('subjectProgress', () => {
  it('hechas/total por materia, con 0/0 si no tiene tareas', () => {
    const subjects: Subject[] = [{ id: 's1', name: 'Redes', color: 'blue' }, { id: 's2', name: 'Vacía', color: 'rose' }]
    const result = subjectProgress([task('a', { subjectId: 's1', completed: true }), task('b', { subjectId: 's1' })], subjects)
    expect(result.map((r) => [r.done, r.total, r.percent])).toEqual([[1, 2, 50], [0, 0, 0]])
  })
})

describe('describeHomeSubtitle', () => {
  it('«Sábado 12 de diciembre · 3 entregas esta semana»', () => {
    expect(describeHomeSubtitle(TODAY, 3)).toBe('Sábado 12 de diciembre · 3 entregas esta semana')
    expect(describeHomeSubtitle(TODAY, 1)).toContain('1 entrega esta semana')
    expect(describeHomeSubtitle(TODAY, 0)).toContain('sin entregas esta semana')
  })
})

describe('computeHistoricProgress (CP-011)', () => {
  it('porcentaje sobre completedTotal + open', () => {
    expect(computeHistoricProgress({ completedTotal: 3, open: 1 })).toEqual({ completed: 3, total: 4, percent: 75 })
  })
  it('sin nada que contar es 0 %, no NaN', () => {
    expect(computeHistoricProgress({ completedTotal: 0, open: 0 })).toEqual({ completed: 0, total: 0, percent: 0 })
  })
  it('todo completado es 100 % y todo abierto 0 %', () => {
    expect(computeHistoricProgress({ completedTotal: 5, open: 0 }).percent).toBe(100)
    expect(computeHistoricProgress({ completedTotal: 0, open: 5 }).percent).toBe(0)
  })
  it('borrar completadas NO baja el histórico: solo cambia `open` del lado de lo abierto', () => {
    // El backend mantiene completedTotal=10 aunque el job de 24 h borre las tareas; open=2 sigue igual.
    expect(computeHistoricProgress({ completedTotal: 10, open: 2 })).toEqual({ completed: 10, total: 12, percent: 83 })
  })
  it('redondea al entero más cercano', () => {
    expect(computeHistoricProgress({ completedTotal: 1, open: 2 }).percent).toBe(33)
    expect(computeHistoricProgress({ completedTotal: 2, open: 1 }).percent).toBe(67)
  })
  it('datos fuera de rango no producen valores negativos ni NaN', () => {
    expect(computeHistoricProgress({ completedTotal: -4, open: 2 })).toEqual({ completed: 0, total: 2, percent: 0 })
    expect(computeHistoricProgress({ completedTotal: Number.NaN, open: 1 })).toEqual({ completed: 0, total: 1, percent: 0 })
  })
})
