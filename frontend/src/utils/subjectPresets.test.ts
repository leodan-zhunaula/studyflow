import { describe, expect, it } from 'vitest'
import { getSubjectDotClass, getSubjectPillClass } from './subjectPresets'

describe('subjectPresets', () => {
  it('traduce una clave conocida a sus clases de Tailwind', () => {
    expect(getSubjectDotClass('emerald')).toBe('bg-emerald-400')
    expect(getSubjectPillClass('emerald')).toContain('text-emerald-300')
  })

  // Datos viejos (clases completas) o una clave mal escrita no deben romper
  // la interfaz: se pintan en gris.
  it('una clave desconocida cae en gris', () => {
    expect(getSubjectDotClass('bg-blue-500/20 text-blue-300')).toBe('bg-slate-400')
    expect(getSubjectPillClass('morado')).toContain('slate')
  })
})
