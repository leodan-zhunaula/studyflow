import { describe, expect, it } from 'vitest'
import { fold, matches } from './text'

describe('fold y matches', () => {
  it('ignoran tildes y mayúsculas', () => {
    expect(fold('Cálculo')).toBe('calculo')
    expect(matches('Cálculo', 'calculo')).toBe(true)
    expect(matches('Ing. de software', 'ING')).toBe(true)
    expect(matches('Inglés', 'ingles')).toBe(true)
  })

  it('no encuentra lo que no está, y una búsqueda vacía encuentra todo', () => {
    expect(matches('Redes', 'física')).toBe(false)
    expect(matches('Redes', '   ')).toBe(true)
  })
})
