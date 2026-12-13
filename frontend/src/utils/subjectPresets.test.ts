/// <reference types="node" />

import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { SUBJECT_PRESET_COLORS, getSubjectDotClass, getSubjectPillClass } from './subjectPresets'

const css = readFileSync(new URL('../styles/tokens.css', import.meta.url), 'utf8')

describe('subjectPresets', () => {
  it('traduce una clave conocida a clases de tokens', () => {
    expect(getSubjectDotClass('emerald')).toBe('bg-subject-emerald-dot')
    expect(getSubjectPillClass('emerald')).toBe('bg-subject-emerald-soft text-subject-emerald-text')
  })

  // Datos viejos (clases completas) o una clave mal escrita no deben romper
  // la interfaz: se pintan en neutro.
  it('una clave desconocida cae en neutro', () => {
    expect(getSubjectDotClass('bg-blue-500/20 text-blue-300')).toBe('bg-text-muted')
    expect(getSubjectPillClass('morado')).toBe('bg-bg-column text-text-secondary')
  })

  // Si se añade una materia a la lista y se olvida su token, la pastilla saldría
  // sin color: esta prueba lo detecta.
  it('cada color tiene sus tres tokens definidos en tokens.css', () => {
    for (const { id } of SUBJECT_PRESET_COLORS) {
      for (const part of ['dot', 'soft', 'text']) {
        expect(css, `falta --color-subject-${id}-${part}`).toContain(`--color-subject-${id}-${part}:`)
      }
    }
  })
})
