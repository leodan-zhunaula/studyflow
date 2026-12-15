/// <reference types="node" />
// Comprueba el contraste WCAG AA de TODOS los pares texto/fondo del design
// system, en las 4 combinaciones (claro/oscuro × rojo/azul). Lee tokens.css, que
// es la única fuente de verdad: si alguien cambia un color y rompe el contraste,
// esta prueba falla.

import { describe, expect, it } from 'vitest'

import { readFileSync } from 'node:fs'

const css = readFileSync(new URL('./tokens.css', import.meta.url), 'utf8')

// Lee TODAS las reglas `selectores { --var: valor; }` de tokens.css, en orden.
const rules = [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/(^|\n)([^{}@\n/][^{}]*)\{([^}]*)\}/g)]
  .filter((m) => m[2].includes('['  ) || m[2].includes(':root'))
  .map((m) => ({
    selectors: m[2].split(',').map((x) => x.trim()),
    vars: Object.fromEntries([...m[3].matchAll(/--([\w-]+):\s*([^;]+);/g)].map((v) => [v[1], v[2].trim()])),
  }))

type Mode = 'light' | 'dark'
type Accent = 'red' | 'blue'

// Aplica las reglas que el navegador aplicaría a <html data-theme=… data-accent=…>,
// en el mismo orden, y resuelve los `var(--otro)`.
function tokens(mode: Mode, accent: Accent): Record<string, string> {
  const matches = new Set([':root', '[data-theme]', `[data-theme='${mode}']`, `[data-accent='${accent}']`])
  const merged: Record<string, string> = {}
  for (const rule of rules) if (rule.selectors.some((sel) => matches.has(sel))) Object.assign(merged, rule.vars)
  const resolve = (value: string): string => {
    const ref = value.match(/^var\(--([\w-]+)\)$/)
    return ref ? resolve(merged[ref[1]]) : value
  }
  return Object.fromEntries(Object.entries(merged).map(([name, value]) => [name, resolve(value)]))
}

// Figma define los fondos «suaves» con transparencia (#2563eb1f). Para medir el
// contraste hay que saber de qué color resulta: se mezclan sobre `base` (la
// superficie donde se usan).
function flatten(color: string, base: string): string {
  if (color.length !== 9) return color
  const alpha = parseInt(color.slice(7, 9), 16) / 255
  const mixed = [1, 3, 5].map((i) => {
    const fg = parseInt(color.slice(i, i + 2), 16)
    const bg = parseInt(base.slice(i, i + 2), 16)
    return Math.round(fg * alpha + bg * (1 - alpha)).toString(16).padStart(2, '0')
  })
  return '#' + mixed.join('')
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
  // Los fondos con transparencia se miden sobre la superficie (tarjetas y paneles).
  const atLeast = (fg: string, bg: string, min: number) =>
    expect(contrast(flatten(t[fg], t['bg-surface']), flatten(t[bg], t['bg-surface']))).toBeGreaterThanOrEqual(min)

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

  it('insignias de tarea: cada tono sobre su fondo suave en la tarjeta y en la tarjeta vencida', () => {
    for (const status of STATUSES) {
      atLeast(`status-${status}-text`, `status-${status}-soft`, 4.5)
    }
    atLeast('status-danger-text', 'bg-overdue', 4.5)
    atLeast('priority-high-text', 'bg-overdue', 4.5)
  })

  it('prioridad alta', () => {
    atLeast('priority-high-text', 'priority-high-soft', 4.5)
    atLeast('priority-high-text', 'bg-surface', 4.5)
    atLeast('priority-high', 'bg-surface', 3)
  })

  // En Figma la pastilla de materia es neutra (texto secundario sobre surface-hover):
  // el color solo vive en el punto, que además va siempre con el nombre al lado,
  // así que no depende del color. Se comprueba que el texto de la pastilla se lea
  // y que cada materia tenga su punto definido.
  it('pastilla de materia: texto secundario sobre surface-hover y sobre el fondo vencido', () => {
    atLeast('text-secondary', 'bg-surface-hover', 4.5)
    atLeast('text-secondary', 'bg-overdue', 4.5)
  })

  it.each(SUBJECTS)('materia %s tiene su punto definido', (subject) => {
    expect(t[`subject-${subject}-dot`]).toMatch(/^#[0-9a-f]{6}$/)
  })
})

// --- Temas especiales (Pink Floyd y Whole Lotta Red) --------------------------------------------
// Sus superficies son translúcidas: se miden mezcladas sobre el fondo de la app (el peor caso es
// la superficie sobre el negro del tema; la ilustración solo añade color detrás del vidrio).
describe.each(['pinkfloyd', 'wholelotta'])('contraste AA — tema especial %s', (special) => {
  const matches = new Set([':root', '[data-theme]', "[data-theme='dark']", `html[data-special='${special}']`])
  const merged: Record<string, string> = {}
  for (const rule of rules) if (rule.selectors.some((sel) => matches.has(sel))) Object.assign(merged, rule.vars)
  const resolve = (value: string): string => {
    const ref = value.match(/^var\(--([\w-]+)\)$/)
    return ref ? resolve(merged[ref[1]]) : value
  }
  const t = Object.fromEntries(Object.entries(merged).map(([name, value]) => [name, resolve(value)]))
  const app = t['bg-app']
  // color de una superficie sobre el fondo de la app (y, para lo «suave», sobre la superficie)
  const surface = flatten(t['bg-surface'], app)
  const over = (name: string, base: string) => flatten(t[name], base)

  it.each(['text-primary', 'text-secondary', 'text-muted', 'accent-text'])('texto %s sobre app, tarjeta, columna y menú: 4.5:1', (fg) => {
    for (const bg of ['bg-app', 'bg-surface', 'bg-column', 'bg-sidebar', 'bg-input']) {
      const base = bg === 'bg-app' ? app : flatten(t[bg], app)
      expect(contrast(over(fg, base), base)).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('texto sobre el acento: relleno principal, su hover y la pastilla suave', () => {
    expect(contrast(t['text-on-accent'], t['accent-strong'])).toBeGreaterThanOrEqual(4.5)
    expect(contrast(t['text-on-accent'], t['accent-hover'])).toBeGreaterThanOrEqual(4.5)
    const soft = flatten(t['accent-soft'], surface)
    expect(contrast(over('accent-text', soft), soft)).toBeGreaterThanOrEqual(4.5)
  })

  it.each(['info', 'warning', 'success', 'danger'])('estado %s: texto sobre su fondo suave y sobre la tarjeta', (status) => {
    const soft = flatten(t[`status-${status}-soft`], surface)
    expect(contrast(t[`status-${status}-text`], soft)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(t[`status-${status}-text`], surface)).toBeGreaterThanOrEqual(4.5)
  })

  it('prioridad alta y tarea vencida', () => {
    const soft = flatten(t['priority-high-soft'], surface)
    expect(contrast(t['priority-high-text'], soft)).toBeGreaterThanOrEqual(4.5)
    const overdue = flatten(t['bg-overdue'], surface)
    for (const fg of ['text-primary', 'text-muted', 'status-danger-text', 'priority-high-text']) expect(contrast(t[fg], overdue)).toBeGreaterThanOrEqual(4.5)
  })

  it('el acento y el borde de campo se ven (3:1)', () => {
    expect(contrast(t['accent-default'], surface)).toBeGreaterThanOrEqual(3)
    expect(contrast(flatten(t['border-field'], t['bg-input']), flatten(t['bg-input'], app))).toBeGreaterThanOrEqual(3)
  })

  it('define el punto de cada materia', () => {
    for (const s of SUBJECTS) expect(t[`subject-${s}-dot`]).toMatch(/^#[0-9a-f]{6}$/)
  })
})
