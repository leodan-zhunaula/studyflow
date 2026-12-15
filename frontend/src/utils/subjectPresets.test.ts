/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { SUBJECT_PRESET_COLORS, getSubjectDotClass } from './subjectPresets'

const css = readFileSync(new URL('../styles/tokens.css', import.meta.url), 'utf8')

describe('subjectPresets', () => {
  it('traduce una clave conocida a la clase de su token', () => {
    expect(getSubjectDotClass('emerald')).toBe('bg-subject-emerald-dot')
  })

  // Datos viejos (clases completas) o una clave mal escrita no deben romper
  // la interfaz: se pintan en neutro.
  it('una clave desconocida cae en neutro', () => {
    expect(getSubjectDotClass('bg-blue-500/20 text-blue-300')).toBe('bg-text-muted')
    expect(getSubjectDotClass('morado')).toBe('bg-text-muted')
  })

  // Si se añade una materia a la lista y se olvida su token, el punto saldría
  // sin color: esta prueba lo detecta.
  it('cada color tiene su token definido en tokens.css (claro y oscuro)', () => {
    for (const { id } of SUBJECT_PRESET_COLORS) {
      expect(css, `falta --color-subject-${id}-dot`).toContain(`--color-subject-${id}-dot:`)
      // Claro y oscuro (2) y, si el tema especial lo redefine (Pink Floyd, Whole Lotta Red), hasta 4.
      expect(css.split(`--subject-${id}-dot:`).length - 1, `${id} debe estar en claro y en oscuro`).toBeGreaterThanOrEqual(2)
    }
  })
})
