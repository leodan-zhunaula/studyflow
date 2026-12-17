import { describe, expect, it } from 'vitest'
import type { TaskChange } from '../api/taskChanges'
import { describeChangeMoment, describeRevertConfirm, describeTaskChange, fieldsWithLocalChanges, groupByVersion } from './taskChangeView'

const NOW = new Date('2026-12-16T12:00:00')
const base: TaskChange = { id: 'c', versionId: 'v', kind: 'mine', field: 'dueTime', moodleValue: '23:59', myValue: '20:00', changedAt: '2026-12-16T10:12:00', }
const subjects = [{ id: 'redes', name: 'Redes', color: 'blue' }]

describe('describeTaskChange', () => {
  it('«mine»: Cambiaste … antes → después', () => {
    expect(describeTaskChange(base, subjects, NOW, '24h')).toBe('Cambiaste la hora: 23:59 → 20:00.')
    expect(describeTaskChange(base, subjects, NOW, '12h')).toBe('Cambiaste la hora: 11:59 PM → 8:00 PM.')
  })

  it('«moodleOverride»: Moodle actualizó … y se guardó la tuya', () => {
    const c: TaskChange = { ...base, kind: 'moodleOverride', field: 'description' }
    expect(describeTaskChange(c, subjects, NOW, '24h')).toBe('Moodle actualizó la descripción. Se aplicó su versión y se guardó la tuya aquí.')
  })

  it('la materia se escribe por su nombre y lo vacío como «Sin materia»', () => {
    const c: TaskChange = { ...base, field: 'subjectId', moodleValue: null, myValue: 'redes' }
    expect(describeTaskChange(c, subjects, NOW, '24h')).toBe('Cambiaste la materia: Sin materia → Redes.')
    expect(describeTaskChange({ ...c, myValue: 'borrada' }, subjects, NOW, '24h')).toContain('Otra materia')
  })

  it('un texto largo se recorta', () => {
    const c: TaskChange = { ...base, field: 'description', moodleValue: 'a'.repeat(100), myValue: 'corto' }
    expect(describeTaskChange(c, subjects, NOW, '24h')).toContain('…')
  })
})

describe('describeChangeMoment', () => {
  it('hoy, ayer y una fecha', () => {
    expect(describeChangeMoment('2026-12-16T10:12:00', NOW, '24h')).toBe('Hoy 10:12')
    expect(describeChangeMoment('2026-12-15T20:00:00', NOW, '24h')).toBe('Ayer 20:00')
    expect(describeChangeMoment('2026-12-12T15:58:00', NOW, '24h')).toBe('12 dic 15:58')
  })
})

describe('reversión', () => {
  it('cuenta campos distintos y los nombra', () => {
    const cs: TaskChange[] = [base, { ...base, id: 'd', field: 'dueDate' }, { ...base, id: 'e' }]
    expect(fieldsWithLocalChanges(cs)).toEqual(['dueTime', 'dueDate'])
    expect(describeRevertConfirm(cs)).toBe('Se restaurarán todos tus cambios a la vez: hora, fecha.')
    expect(describeRevertConfirm([])).toBe('No hay cambios que restaurar.')
  })
})

describe('groupByVersion', () => {
  const fila = (id: string, versionId: string, field: TaskChange['field'], changedAt: string): TaskChange => ({ ...base, id, versionId, field, changedAt })

  it('junta las filas de una misma versión y conserva el orden (más reciente primero)', () => {
    const filas = [fila('a', 'v2', 'dueDate', '2026-12-16T10:12:00'), fila('b', 'v2', 'dueTime', '2026-12-16T10:12:00'), fila('c', 'v1', 'description', '2026-12-12T15:58:00')]
    const versiones = groupByVersion(filas)
    expect(versiones.map((v) => v.versionId)).toEqual(['v2', 'v1'])
    expect(versiones[0].changes.map((c) => c.field)).toEqual(['dueDate', 'dueTime'])
    expect(versiones[1].changes).toHaveLength(1)
  })

  it('una versión intercalada con otra no se parte en dos', () => {
    const filas = [fila('a', 'v2', 'dueDate', '2026-12-16T10:12:00'), fila('b', 'v1', 'title', '2026-12-12T10:00:00'), fila('c', 'v2', 'dueTime', '2026-12-16T10:13:00')]
    const versiones = groupByVersion(filas)
    expect(versiones).toHaveLength(2)
    expect(versiones[0].versionId).toBe('v2')
    expect(versiones[0].changes).toHaveLength(2)
    expect(versiones[0].changedAt).toBe('2026-12-16T10:13:00') // la fila más reciente
  })

  it('sin filas, sin versiones', () => {
    expect(groupByVersion([])).toEqual([])
  })
})
