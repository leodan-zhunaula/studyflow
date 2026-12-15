// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import {
  THEME_STORAGE_KEY,
  applyTheme,
  parseAccent,
  parseSpecial,
  parseThemePreference,
  readStored,
  resolveTheme,
  writeStored,
} from './theme'

afterEach(() => localStorage.clear())

describe('resolveTheme', () => {
  it("'system' sigue al sistema operativo", () => {
    expect(resolveTheme('system', true)).toBe('dark')
    expect(resolveTheme('system', false)).toBe('light')
  })

  it('una elección explícita ignora al sistema operativo', () => {
    expect(resolveTheme('light', true)).toBe('light')
    expect(resolveTheme('dark', false)).toBe('dark')
  })
})

describe('preferencias guardadas', () => {
  it("sin nada guardado (o con basura) el tema es 'system' y el acento 'red'", () => {
    expect(parseThemePreference(null)).toBe('system')
    expect(parseThemePreference('violeta')).toBe('system')
    expect(parseAccent(null)).toBe('red')
    expect(parseAccent('verde')).toBe('red')
  })

  it('reconoce los valores válidos', () => {
    expect(parseThemePreference('dark')).toBe('dark')
    expect(parseThemePreference('light')).toBe('light')
    expect(parseAccent('blue')).toBe('blue')
  })

  it('guarda y lee de localStorage', () => {
    writeStored(THEME_STORAGE_KEY, 'dark')
    expect(readStored(THEME_STORAGE_KEY)).toBe('dark')
  })

  it('si localStorage falla, no rompe la app', () => {
    const original = Storage.prototype.getItem
    Storage.prototype.getItem = () => {
      throw new Error('bloqueado')
    }
    expect(readStored(THEME_STORAGE_KEY)).toBeNull()
    Storage.prototype.getItem = original
  })
})

describe('applyTheme', () => {
  it('escribe data-theme y data-accent en el elemento', () => {
    const root = document.createElement('html')
    applyTheme(root, 'dark', 'blue')
    expect(root.dataset.theme).toBe('dark')
    expect(root.dataset.accent).toBe('blue')
  })
})

describe('tema especial', () => {
  it("sin nada guardado (o con basura) no hay tema especial", () => {
    expect(parseSpecial(null)).toBe('none')
    expect(parseSpecial('rosa')).toBe('none')
    expect(parseSpecial('pinkfloyd')).toBe('pinkfloyd')
    expect(parseSpecial('wholelotta')).toBe('wholelotta')
  })

  it('un tema especial fuerza data-theme oscuro y escribe data-special; al quitarlo se recupera lo elegido', () => {
    const root = document.createElement('div')
    applyTheme(root, 'light', 'blue', 'pinkfloyd')
    expect(root.dataset.theme).toBe('dark')
    expect(root.dataset.special).toBe('pinkfloyd')
    expect(root.dataset.accent).toBe('blue') // el acento elegido no se pierde: solo queda en pausa
    applyTheme(root, 'light', 'blue', 'none')
    expect(root.dataset.theme).toBe('light')
    expect(root.dataset.special).toBeUndefined()
  })
})
