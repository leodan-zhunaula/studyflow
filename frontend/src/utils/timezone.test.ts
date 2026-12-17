import { describe, expect, it } from 'vitest'
import { isPlausibleTimeZone, timezonePatch } from './timezone'

describe('timezonePatch (Q-11)', () => {
  it('misma zona: no hace falta enviar nada', () => {
    expect(timezonePatch('America/Guayaquil', 'America/Guayaquil')).toBeNull()
  })
  it('zona distinta: envía la del navegador', () => {
    expect(timezonePatch('Europe/Madrid', 'America/Guayaquil')).toEqual({ timezone: 'Europe/Madrid' })
  })
  it('el navegador no informa una zona usable: no se toca la de la cuenta', () => {
    expect(timezonePatch(undefined, 'America/Guayaquil')).toBeNull()
    expect(timezonePatch('', 'America/Guayaquil')).toBeNull()
    expect(timezonePatch('no es zona!', 'America/Guayaquil')).toBeNull()
  })
  it('es sensible a mayúsculas: no «corrige» nombres', () => {
    expect(timezonePatch('america/guayaquil', 'America/Guayaquil')).toEqual({ timezone: 'america/guayaquil' })
  })
})

describe('isPlausibleTimeZone', () => {
  it('acepta nombres IANA habituales', () => {
    for (const z of ['America/Guayaquil', 'UTC', 'Etc/GMT+5', 'America/Argentina/Buenos_Aires', 'Asia/Kolkata']) expect(isPlausibleTimeZone(z)).toBe(true)
  })
  it('rechaza basura', () => {
    for (const z of ['', ' ', 'a b', '../etc', 'America//X', '1/2', null, undefined, 'x'.repeat(65)]) expect(isPlausibleTimeZone(z as string)).toBe(false)
  })
})
