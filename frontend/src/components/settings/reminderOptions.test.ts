import { describe, expect, it } from 'vitest'
import { OFFSET_PRESETS, TIME_OPTIONS, describeOffsets, findOffsetPreset } from './reminderOptions'

describe('reminderOptions', () => {
  it('el valor por defecto del contrato ([1440, 60]) es «1 día y 1 hora antes»', () => {
    expect(findOffsetPreset([1440, 60])?.label).toBe('1 día y 1 hora antes')
  })

  it('unos minutos que no son un preset no se encuentran, y se describen', () => {
    expect(findOffsetPreset([30])).toBeUndefined()
    expect(describeOffsets([2880, 90, 30])).toBe('2 d, 90 min, 30 min antes')
    expect(describeOffsets([120])).toBe('2 h antes')
  })

  it('todos los presets son válidos para el backend: no vacíos y sin negativos', () => {
    for (const preset of OFFSET_PRESETS) {
      expect(preset.minutes.length).toBeGreaterThan(0)
      expect(preset.minutes.every((m) => Number.isInteger(m) && m >= 0)).toBe(true)
    }
  })

  it('las horas van de 00:00 a 23:30 cada media hora, en formato HH:MM', () => {
    expect(TIME_OPTIONS).toHaveLength(48)
    expect(TIME_OPTIONS[0]).toBe('00:00')
    expect(TIME_OPTIONS[47]).toBe('23:30')
    expect(TIME_OPTIONS.every((t) => /^\d\d:(00|30)$/.test(t))).toBe(true)
  })
})
