/// <reference types="node" />
// Comprueba el contraste WCAG AA de TODOS los pares texto/fondo del design
// system, en las 4 combinaciones (claro/oscuro × rojo/azul). Lee tokens.css, que
// es la única fuente de verdad: si alguien cambia un color y rompe el contraste,
// esta prueba falla.

import { describe, expect, it } from 'vitest'

import { readFileSync } from 'node:fs'

const css = readFileSync(new URL('./tokens.css', import.meta.url), 'utf8')

// Devuelve las variables `--nombre: valor;` de UN bloque de selector.
function block(selector: string): Record<string, string> {
  const start = css.indexOf(`${selector} {`)
  if (start === -1) throw new Error(`No encuentro el bloque ${selector}`)
  const body = css.slice(css.indexOf('{', start) + 1, css.indexOf('\n}', start))
  const vars: Record<string, string> = {}
  for (const match of body.matchAll(/--([\w-]+):\s*([^;]+);/g)) vars[match[1]] = match[2].trim()
  return vars
}

type Mode = 'light' | 'dark'
type Accent = 'red' | 'blue'

// Une los bloques en el mismo orden en que el navegador los aplica y resuelve
// los `var(--otro)`.
function tokens(mode: Mode, accent: Accent): Record<string, string> {
  const merged = {
    ...block(':root'),
    ...(accent === 'blue' ? block("[data-accent='blue']") : {}),
    ...(mode === 'dark' ? block("[data-theme='dark']") : {}),
  }
  const resolve = (value: string): string => {
    const ref = value.match(/^var\(--([\w-]+)\)$/)
    return ref ? resolve(merged[ref[1]]) : value
  }
  return Object.fromEntries(Object.entries(merged).map(([name, value]) => [name, resolve(value)]))
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const channel = parseInt(hex.slice(i, i + 2), 16) / 255
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

export function contrast(a: string, b: string): number {
  const [lighter, darker] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (lighter + 0.05) / (darker + 0.05)
}

const SUBJECTS = ['blue', 'cyan', 'indigo', 'emerald', 'purple', 'rose', 'amber', 'sky']
const STATUSES = ['info', 'warning', 'success', 'danger']
const SURFACES = ['bg-app', 'bg-sidebar', 'bg-surface', 'bg-surface-hover', 'bg-column', 'bg-input']

describe.each([
  ['light', 'red'],
  ['light', 'blue'],
  ['dark', 'red'],
  ['dark', 'blue'],
] as Array<[Mode, Accent]>)('contraste AA — tema %s, acento %s', (mode, accent) => {
  const t = tokens(mode, accent)
  const atLeast = (fg: string, bg: string, min: number) => expect(contrast(t[fg], t[bg])).toBeGreaterThanOrEqual(min)

  it.each(SURFACES.flatMap((bg) => ['text-primary', 'text-secondary', 'text-muted', 'accent-text'].map((fg) => [fg, bg])))(
    'texto %s sobre %s: 4.5:1',
    (fg, bg) => atLeast(fg, bg, 4.5),
  )

  it('texto sobre el fondo de «vencida»', () => {
    atLeast('text-primary', 'bg-overdue', 4.5)
    atLeast('text-muted', 'bg-overdue', 4.5)
    atLeast('status-danger-text', 'bg-overdue', 4.5)
  })

  it('texto del acento sobre su fondo suave y texto principal sobre él', () => {
    atLeast('accent-text', 'accent-soft', 4.5)
    atLeast('text-primary', 'accent-soft', 4.5)
  })

  it('botones: texto blanco sobre el acento principal y su hover', () => {
    atLeast('text-on-accent', 'accent-strong', 4.5)
    atLeast('text-on-accent', 'accent-hover', 4.5)
  })

  it('el acento y el borde de campo se ven (3:1 para elementos no textuales)', () => {
    atLeast('accent-default', 'bg-surface', 3)
    atLeast('accent-default', 'bg-app', 3)
    atLeast('border-field', 'bg-surface', 3)
    atLeast('border-field', 'bg-input', 3)
  })

  it.each(STATUSES)('estado %s: texto sobre su fondo suave y sobre la superficie, y relleno con texto blanco', (status) => {
    atLeast(`status-${status}-text`, `status-${status}-soft`, 4.5)
    atLeast(`status-${status}-text`, 'bg-surface', 4.5)
    atLeast('text-on-accent', `status-${status}-strong`, 4.5)
    atLeast(`status-${status}`, 'bg-surface', 3)
  })

  it('prioridad alta', () => {
    atLeast('priority-high-text', 'priority-high-soft', 4.5)
    atLeast('priority-high-text', 'bg-surface', 4.5)
    atLeast('priority-high', 'bg-surface', 3)
  })

  it.each(SUBJECTS)('materia %s: texto sobre su pastilla y sobre la superficie, y punto visible', (subject) => {
    atLeast(`subject-${subject}-text`, `subject-${subject}-soft`, 4.5)
    atLeast(`subject-${subject}-text`, 'bg-surface', 4.5)
    atLeast(`subject-${subject}-dot`, 'bg-surface', 3)
    atLeast(`subject-${subject}-dot`, 'bg-column', 3)
  })
})
