import { describe, expect, it } from 'vitest'
import { describeDueChoice, describeReminder, filterSubjects, nextMonday, parseTimeInput, subjectNameExists } from './taskEditor'

describe('nextMonday', () => {
  it('desde un sábado es el lunes siguiente; desde un lunes, el de la semana próxima', () => {
    expect(nextMonday('2026-12-12')).toBe('2026-12-14') // sábado
    expect(nextMonday('2026-12-14')).toBe('2026-12-21') // lunes
    expect(nextMonday('2026-12-13')).toBe('2026-12-14') // domingo
  })
})

describe('describeDueChoice', () => {
  it('con fecha y sin hora usa 23:59; sin fecha lo dice', () => {
    expect(describeDueChoice('2026-12-12', null)).toBe('Sáb 12 dic · 23:59')
    expect(describeDueChoice('2026-12-12', '18:00')).toBe('Sáb 12 dic · 18:00')
    expect(describeDueChoice(null, null)).toBe('Sin fecha')
  })
})

describe('parseTimeInput', () => {
  it('acepta formatos comunes y rechaza horas imposibles', () => {
    expect(parseTimeInput('8:30')).toBe('08:30')
    expect(parseTimeInput('0830')).toBe('08:30')
    expect(parseTimeInput('23:59')).toBe('23:59')
    expect(parseTimeInput('24:00')).toBeNull()
    expect(parseTimeInput('12:60')).toBeNull()
    expect(parseTimeInput('abc')).toBeNull()
  })
})

describe('materias', () => {
  const subjects = [{ name: 'Ing. de software' }, { name: 'Inglés' }, { name: 'Redes' }]
  it('filtra sin distinguir mayúsculas ni tildes', () => {
    expect(filterSubjects(subjects, 'ing').map((s) => s.name)).toEqual(['Ing. de software', 'Inglés'])
    expect(filterSubjects(subjects, 'INGLES').map((s) => s.name)).toEqual(['Inglés'])
    expect(filterSubjects(subjects, '')).toHaveLength(3)
  })
  it('detecta un nombre existente', () => {
    expect(subjectNameExists(subjects, 'ingles')).toBe(true)
    expect(subjectNameExists(subjects, 'Ing')).toBe(false)
  })
})

describe('describeReminder', () => {
  it('el general usa la etiqueta de Configuración', () => {
    expect(describeReminder('default', '1 día antes · 20:00')).toBe('1 día antes · 20:00')
    expect(describeReminder('none', 'x')).toBe('Sin recordatorio')
  })
})
