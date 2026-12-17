import { describe, expect, it } from 'vitest'
import { descriptionExceedsLimit, isTitleTooLong, TITLE_MAX_LENGTH, titleLength } from './taskRules'

describe('taskRules: título', () => {
  it('el máximo es 250, igual que el backend', () => {
    expect(TITLE_MAX_LENGTH).toBe(250)
  })

  it('mide sin los espacios de los extremos', () => {
    expect(titleLength('  hola  ')).toBe(4)
    expect(isTitleTooLong(`  ${'a'.repeat(250)}  `)).toBe(false)
  })

  it('251 caracteres ya es demasiado', () => {
    expect(isTitleTooLong('a'.repeat(251))).toBe(true)
  })
})

describe('descriptionExceedsLimit (Q-05)', () => {
  const exacta = 'a'.repeat(3000)
  const larga = 'a'.repeat(3001)
  it('tarea manual nueva: 3 000 caben, 3 001 no', () => {
    expect(descriptionExceedsLimit(exacta)).toBe(false)
    expect(descriptionExceedsLimit(larga)).toBe(true)
    expect(descriptionExceedsLimit('')).toBe(false)
  })
  it('se mide sin recortar espacios, igual que el backend', () => {
    expect(descriptionExceedsLimit(' '.repeat(3001))).toBe(true)
  })
  it('Moodle: una descripción larga SIN tocar no bloquea (se edita otro campo)', () => {
    expect(descriptionExceedsLimit(larga, larga)).toBe(false)
  })
  it('Moodle: si la persona la edita y sigue pasando de 3 000, sí se bloquea', () => {
    expect(descriptionExceedsLimit(larga + 'b', larga)).toBe(true)
  })
  it('Moodle: recortarla por debajo del límite es válido', () => {
    expect(descriptionExceedsLimit(exacta, larga)).toBe(false)
  })
})
