import { describe, expect, it } from 'vitest'
import { isTitleTooLong, TITLE_MAX_LENGTH, titleLength } from './taskRules'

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
