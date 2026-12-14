import { describe, expect, it } from 'vitest'
import type { ReviewItem } from '../api/review'
import type { Subject, Task } from '../types'
import {
  CHANGE_FIELD_LABEL,
  countReviewItems,
  describeAutoDelete,
  describeDeadline,
  describeMoodleSubtitle,
  describeResolution,
  describeDue,
  describeMoment,
  duplicateChoices,
  formatChangeValue,
  formatShortDate,
  groupReviewItems,
  includesCompletedRow,
  isAutoDeleteSoon,
  orderDuplicatePair,
} from './reviewView'

// «Ahora» fijo: sábado 12 dic 2026, 16:00 (hora local).
const NOW = new Date(2026, 11, 12, 16, 0)
const at = (y: number, m: number, d: number, h = 0, min = 0) => new Date(y, m - 1, d, h, min).toISOString()

function item(over: Partial<ReviewItem>): ReviewItem {
  return { id: 'r', type: 'missing', taskId: 't', otherTaskId: null, subjectId: null, similarSubjectId: null, courseCode: null, importedTaskCount: null, similarity: null, changes: null, createdAt: at(2026, 12, 12, 15, 58), keptAt: null, autoDeleteAt: null, ...over }
}

function task(over: Partial<Task>): Task {
  return { id: 't', title: 'Tarea', description: '', subjectId: null, priority: 'medium', dueDate: null, dueTime: null, completed: false, source: 'manual', linkedToMoodle: false, moodleUpdatedAt: null, externalUrl: null, createdAt: '', updatedAt: '', ...over }
}

describe('groupReviewItems / countReviewItems', () => {
  it('reparte por tipo y cuenta cada subpestaña', () => {
    const items = [item({ id: 'a', type: 'missing' }), item({ id: 'b', type: 'duplicate' }), item({ id: 'c', type: 'changed' }), item({ id: 'd', type: 'changed' })]
    expect(countReviewItems(items)).toEqual({ missing: 1, duplicate: 1, changed: 2, subject: 0 })
  })

  it('los «volvió a Moodle» van en «Ya no está» y cuentan ahí (contrato § 2.5)', () => {
    const items = [item({ id: 'm', type: 'missing' }), item({ id: 'r', type: 'returned' })]
    expect(countReviewItems(items).missing).toBe(2)
    expect(countReviewItems(items).changed).toBe(0)
  })

  it('dentro de «Ya no está», los «volvió» salen primero y en orden de antigüedad', () => {
    const items = [
      item({ id: 'm1', type: 'missing' }),
      item({ id: 'r2', type: 'returned', createdAt: at(2026, 12, 12, 9) }),
      item({ id: 'r1', type: 'returned', createdAt: at(2026, 12, 10, 9) }),
      item({ id: 'm2', type: 'missing' }),
    ]
    expect(groupReviewItems(items).missing.map((i) => i.id)).toEqual(['r1', 'r2', 'm1', 'm2'])
  })

  it('conserva el orden de la API (más antiguos primero) dentro de cada tipo', () => {
    const items = [item({ id: 'c1', type: 'changed' }), item({ id: 'c2', type: 'changed' })]
    expect(groupReviewItems(items).changed.map((i) => i.id)).toEqual(['c1', 'c2'])
  })

  it('sin avisos, todo en cero', () => {
    expect(countReviewItems([])).toEqual({ missing: 0, duplicate: 0, changed: 0, subject: 0 })
  })
})

describe('describeMoment', () => {
  it('hoy, ayer y fecha', () => {
    expect(describeMoment(at(2026, 12, 12, 15, 58), NOW)).toBe('hoy 15:58')
    expect(describeMoment(at(2026, 12, 11, 9, 12), NOW)).toBe('ayer 09:12')
    expect(describeMoment(at(2026, 12, 8, 9, 12), NOW)).toBe('el 8 dic')
  })

  it('respeta el formato de 12 horas', () => {
    expect(describeMoment(at(2026, 12, 12, 15, 58), NOW, '12h')).toBe('hoy 3:58 PM')
  })

  it('justo después de medianoche cuenta como el día nuevo', () => {
    const justAfterMidnight = new Date(2026, 11, 13, 0, 5)
    expect(describeMoment(at(2026, 12, 12, 23, 50), justAfterMidnight)).toBe('ayer 23:50')
  })
})

describe('describeAutoDelete / isAutoDeleteSoon', () => {
  it('mañana, en N días, hoy y ya vencido', () => {
    expect(describeAutoDelete(at(2026, 12, 13, 15, 58), NOW)).toBe('se borra mañana')
    expect(describeAutoDelete(at(2026, 12, 15, 15, 58), NOW)).toBe('se borra en 3 días')
    expect(describeAutoDelete(at(2026, 12, 12, 23, 0), NOW)).toBe('se borra hoy')
    expect(describeAutoDelete(at(2026, 12, 12, 10, 0), NOW)).toBe('se borra ahora')
  })

  it('«pronto» = en menos de 24 h; sin fecha nunca', () => {
    expect(isAutoDeleteSoon(at(2026, 12, 13, 15, 59), NOW)).toBe(true)
    expect(isAutoDeleteSoon(at(2026, 12, 13, 16, 1), NOW)).toBe(false)
    expect(isAutoDeleteSoon(null, NOW)).toBe(false)
  })
})

describe('fechas de tarjeta', () => {
  it('formatShortDate: día de la semana, y el año solo si no es el actual', () => {
    expect(formatShortDate('2026-12-17', NOW)).toBe('Jue 17 dic')
    expect(formatShortDate('2027-01-04', NOW)).toBe('Lun 4 ene 2027')
  })

  it('describeDue distingue vencida de por vencer', () => {
    expect(describeDue('2026-12-10', NOW)).toBe('venció el 10 dic')
    expect(describeDue('2026-12-18', NOW)).toBe('vence el 18 dic')
    expect(describeDue(null, NOW)).toBe('sin fecha')
  })
})

describe('formatChangeValue', () => {
  const subjects: Subject[] = [{ id: 'redes', name: 'Redes', color: 'blue' }]
  const change = (field: Parameters<typeof formatChangeValue>[0]['field']) => ({ field, before: null, after: null })

  it('fecha, hora y materia legibles', () => {
    expect(formatChangeValue(change('dueDate'), '2026-12-19', subjects, NOW, '24h')).toBe('Sáb 19 dic')
    expect(formatChangeValue(change('dueTime'), '23:59', subjects, NOW, '12h')).toBe('11:59 PM')
    expect(formatChangeValue(change('subjectId'), 'redes', subjects, NOW, '24h')).toBe('Redes')
  })

  it('una materia que ya no existe no rompe: «Otra materia»', () => {
    expect(formatChangeValue(change('subjectId'), 'borrada', subjects, NOW, '24h')).toBe('Otra materia')
  })

  it('vacío: «Sin materia» para la materia y «(vacío)» para el resto', () => {
    expect(formatChangeValue(change('subjectId'), null, subjects, NOW, '24h')).toBe('Sin materia')
    expect(formatChangeValue(change('description'), '', subjects, NOW, '24h')).toBe('(vacío)')
  })

  it('el texto se muestra tal cual', () => {
    expect(formatChangeValue(change('title'), 'Taller de subredes', subjects, NOW, '24h')).toBe('Taller de subredes')
  })

  it('cada campo tiene su etiqueta', () => {
    expect(Object.keys(CHANGE_FIELD_LABEL).sort()).toEqual(['description', 'dueDate', 'dueTime', 'subjectId', 'title'])
  })
})

describe('includesCompletedRow', () => {
  it('solo con la tarea completada (Moodle nunca cambia «completada»)', () => {
    expect(includesCompletedRow(task({ completed: true }))).toBe(true)
    expect(includesCompletedRow(task({ completed: false }))).toBe(false)
    expect(includesCompletedRow(undefined)).toBe(false)
  })
})

describe('duplicados', () => {
  const moodle = task({ id: 'm', source: 'moodle', title: 'Entregar informe de laboratorio de Redes' })
  const mine = task({ id: 'u', source: 'manual', title: 'Informe laboratorio redes' })

  it('el par se ordena con la de Moodle primero', () => {
    expect(orderDuplicatePair(mine, moodle).map((t) => t.id)).toEqual(['m', 'u'])
    expect(orderDuplicatePair(moodle, mine).map((t) => t.id)).toEqual(['m', 'u'])
  })

  it('una de Moodle y una mía: «la mía» y «la de Moodle» (primaria)', () => {
    const choices = duplicateChoices(moodle, mine)
    expect(choices).toEqual([
      { label: 'Quedarme con la mía', keepTaskId: 'u', primary: false },
      { label: 'Quedarme con la de Moodle', keepTaskId: 'm', primary: true },
    ])
    expect(duplicateChoices(mine, moodle)).toEqual(choices)
  })

  it('del mismo origen se nombran por su título (recortado)', () => {
    const a = task({ id: 'a', source: 'manual', title: 'Un título muy largo que no cabe en el botón' })
    const b = task({ id: 'b', source: 'manual', title: 'Corto' })
    const choices = duplicateChoices(a, b)
    expect(choices.map((c) => c.keepTaskId)).toEqual(['a', 'b'])
    expect(choices[0].label).toBe('Quedarme con «Un título muy largo que no …»')
    expect(choices[1].label).toBe('Quedarme con «Corto»')
    expect(choices.some((c) => c.primary)).toBe(false)
  })
})

describe('describeDeadline / describeResolution', () => {
  it('fecha y hora del borrado automático', () => {
    expect(describeDeadline(at(2026, 12, 13, 15, 58))).toBe('13 dic a las 15:58')
    expect(describeDeadline(at(2026, 12, 13, 15, 58), '12h')).toBe('13 dic a las 3:58 PM')
  })

  it('cada acción tiene su frase para el lector de pantalla', () => {
    const actions = ['keep', 'discard', 'keepBoth', 'keepOne', 'acceptMoodle', 'keepMine', 'relink', 'keepSeparate']
    for (const action of actions) expect(describeResolution(action, 'Foro 3')).not.toBe('Aviso resuelto.')
    expect(describeResolution('keep', 'Foro 3')).toContain('Foro 3')
    expect(describeResolution('otra', 'x')).toBe('Aviso resuelto.')
  })
})

describe('describeMoodleSubtitle', () => {
  const base = { configured: true, domain: 'aulavirtual.ug.edu.ec', lastSyncAt: at(2026, 12, 12, 15, 58), lastSyncEvents: 24, lastError: null }

  it('cargando, sin configurar, sin sincronizar', () => {
    expect(describeMoodleSubtitle(null, NOW)).toMatch(/Cargando/)
    expect(describeMoodleSubtitle({ ...base, configured: false }, NOW)).toBe('Sin conectar · importa tus entregas desde el calendario del campus')
    expect(describeMoodleSubtitle({ ...base, lastSyncAt: null, lastSyncEvents: null }, NOW)).toBe('Conectado · aulavirtual.ug.edu.ec · aún no has sincronizado')
  })

  it('pantalla 07: última sincronización, eventos y dominio', () => {
    expect(describeMoodleSubtitle(base, NOW)).toBe('Última sincronización: hoy 15:58 · 24 eventos · aulavirtual.ug.edu.ec')
    expect(describeMoodleSubtitle({ ...base, lastSyncEvents: 1 }, NOW)).toContain('1 evento ·')
  })

  it('pantalla 37: la última correcta y cuándo falló', () => {
    const text = describeMoodleSubtitle({ ...base, lastSyncAt: at(2026, 12, 11, 21, 10), lastError: { at: at(2026, 12, 12, 15, 58) } }, NOW)
    expect(text).toBe('Última sincronización correcta: ayer 21:10 · falló hoy 15:58')
  })

  it('con error y sin ninguna sincronización correcta', () => {
    expect(describeMoodleSubtitle({ ...base, lastSyncAt: null, lastError: { at: at(2026, 12, 12, 15, 58) } }, NOW)).toBe('Aún sin sincronización correcta · falló hoy 15:58')
  })
})
