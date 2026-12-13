import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS } from '../settings/types'
import { isValidTime, validateSettings } from './settingsRules'

const ok = (patch: Parameters<typeof validateSettings>[0]) => validateSettings(patch, DEFAULT_SETTINGS)

describe('validateSettings', () => {
  it('los valores por defecto son válidos', () => {
    expect(ok({})).toBeNull()
  })

  describe('borrado automático (mínimo 3 días)', () => {
    it('exige días con el modo autoDelete', () => {
      expect(ok({ missingTaskMode: 'autoDelete', autoDeleteDays: null })).toMatch(/al menos 3 días/)
    })

    it('rechaza 2 días, acepta 3 y más', () => {
      expect(ok({ missingTaskMode: 'autoDelete', autoDeleteDays: 2 })).not.toBeNull()
      expect(ok({ missingTaskMode: 'autoDelete', autoDeleteDays: 3 })).toBeNull()
      expect(ok({ missingTaskMode: 'autoDelete', autoDeleteDays: 30 })).toBeNull()
    })

    it('rechaza decimales y negativos', () => {
      expect(ok({ missingTaskMode: 'autoDelete', autoDeleteDays: 3.5 })).not.toBeNull()
      expect(ok({ missingTaskMode: 'autoDelete', autoDeleteDays: -4 })).not.toBeNull()
    })

    it('con el modo keep no importan los días', () => {
      expect(ok({ missingTaskMode: 'keep', autoDeleteDays: null })).toBeNull()
    })
  })

  describe('recordatorios', () => {
    it('no permite una lista vacía ni minutos negativos', () => {
      expect(ok({ reminderOffsets: [] })).toMatch(/al menos un momento/)
      expect(ok({ reminderOffsets: [60, -1] })).toMatch(/negativos/)
    })

    it('acepta varios momentos', () => {
      expect(ok({ reminderOffsets: [2880, 1440, 60] })).toBeNull()
    })
  })

  describe('entrega de recordatorios', () => {
    it('hora específica con formato válido', () => {
      expect(ok({ reminderDelivery: { mode: 'fixedTime', time: '20:00' } })).toBeNull()
      expect(ok({ reminderDelivery: { mode: 'fixedTime', time: '25:00' } })).toMatch(/HH:MM/)
      expect(ok({ reminderDelivery: { mode: 'fixedTime', time: '8:00' } })).toMatch(/HH:MM/)
    })

    it('la ventana debe empezar antes de terminar', () => {
      expect(ok({ reminderDelivery: { mode: 'window', from: '08:00', to: '21:00' } })).toBeNull()
      expect(ok({ reminderDelivery: { mode: 'window', from: '21:00', to: '08:00' } })).toMatch(/empezar antes/)
      expect(ok({ reminderDelivery: { mode: 'window', from: '09:00', to: '09:00' } })).toMatch(/empezar antes/)
    })
  })

  it('zona horaria desconocida', () => {
    expect(ok({ timezone: 'Marte/Olimpo' })).toMatch(/no existe/)
    expect(ok({ timezone: 'America/Guayaquil' })).toBeNull()
  })
})

describe('isValidTime', () => {
  it('solo acepta HH:MM de 00:00 a 23:59', () => {
    expect(isValidTime('00:00')).toBe(true)
    expect(isValidTime('23:59')).toBe(true)
    expect(isValidTime('24:00')).toBe(false)
    expect(isValidTime('12:60')).toBe(false)
    expect(isValidTime('')).toBe(false)
  })
})
