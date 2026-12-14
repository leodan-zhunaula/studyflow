import { describe, expect, it } from 'vitest'
import {
  DUPLICATE_THRESHOLD,
  diffMoodleFields,
  fingerprint,
  normalizeTitle,
  sameMoodleFields,
  similarity,
} from './review.rules.js'

describe('normalizeTitle', () => {
  it('minúsculas, sin tildes ni signos y con un solo espacio', () => {
    expect(normalizeTitle('  Entrega   Práctica #1!! ')).toBe('entrega practica 1')
  })
  it('conserva la ñ y las letras no latinas (no las confunde con signos)', () => {
    expect(normalizeTitle('Diseño — ÑANDÚ')).toBe('diseno nandu')
  })
  it('texto sin letras ni números → cadena vacía', () => {
    expect(normalizeTitle('  ¡¿?!  ')).toBe('')
  })
})

describe('fingerprint', () => {
  const base = { title: 'Entrega Práctica 1', subjectId: 'redes', dueDate: '2026-11-20' }
  it('es igual con distinto formato de título', () => {
    expect(fingerprint({ ...base, title: 'entrega  practica 1.' })).toBe(fingerprint(base))
  })
  it('cambia con otra materia o con otra fecha', () => {
    expect(fingerprint({ ...base, subjectId: 'bd' })).not.toBe(fingerprint(base))
    expect(fingerprint({ ...base, dueDate: '2026-11-21' })).not.toBe(fingerprint(base))
  })
  it('«Sin materia» y «sin fecha» no chocan con una materia o fecha reales', () => {
    expect(fingerprint({ title: 'A', subjectId: null, dueDate: null })).not.toBe(
      fingerprint({ title: 'A', subjectId: 'x', dueDate: null }),
    )
  })
})

describe('similarity', () => {
  it(`títulos iguales → 100 (≥ ${DUPLICATE_THRESHOLD})`, () => {
    expect(similarity({ title: 'Informe final', description: '' }, { title: 'informe FINAL', description: '' })).toBe(100)
  })
  it('un error de tecleo sigue siendo duplicado', () => {
    const score = similarity(
      { title: 'Entrega del informe de laboratorio', description: '' },
      { title: 'Entrega del informe de laboratorío', description: '' },
    )
    expect(score).toBeGreaterThanOrEqual(DUPLICATE_THRESHOLD)
  })
  it('títulos distintos → bajo', () => {
    expect(
      similarity({ title: 'Examen de redes', description: '' }, { title: 'Ensayo de historia', description: '' }),
    ).toBeLessThan(DUPLICATE_THRESHOLD)
  })
  it('guarda de números: «Tarea 1» y «Tarea 2» no son duplicado', () => {
    expect(similarity({ title: 'Tarea 1', description: '' }, { title: 'Tarea 2', description: '' })).toBe(0)
    expect(similarity({ title: 'Entrega práctica 10', description: '' }, { title: 'Entrega práctica 1', description: '' })).toBe(0)
  })
  it('una descripción vacía no baja la nota de una tarea manual contra una de Moodle', () => {
    const manual = { title: 'Entrega práctica 1', description: '' }
    const moodle = { title: 'Entrega práctica 1', description: 'Sube el PDF al aula virtual antes de la fecha.' }
    expect(similarity(manual, moodle)).toBe(100)
  })
  it('si las dos tienen descripción, también cuenta', () => {
    const a = { title: 'Entrega práctica 1', description: 'Sube el PDF con los resultados del laboratorio.' }
    const b = { title: 'Entrega práctica 1', description: 'Prepara una exposición oral de diez minutos sobre redes.' }
    expect(similarity(a, b)).toBeLessThan(100)
  })
  it('textos vacíos de los dos lados → 100 solo si ambos lo están; uno vacío → 0', () => {
    expect(similarity({ title: '', description: '' }, { title: '', description: '' })).toBe(100)
    expect(similarity({ title: '', description: '' }, { title: 'algo', description: '' })).toBe(0)
  })
})

describe('diffMoodleFields', () => {
  const a = { title: 'T', description: 'd', dueDate: '2026-11-20', dueTime: null, subjectId: 's1' }
  it('sin diferencias → lista vacía', () => {
    expect(diffMoodleFields(a, { ...a })).toEqual([])
    expect(sameMoodleFields(a, { ...a })).toBe(true)
  })
  it('lista solo los campos distintos, con antes y después', () => {
    expect(diffMoodleFields(a, { ...a, dueDate: '2026-11-25', description: 'nueva' })).toEqual([
      { field: 'description', before: 'd', after: 'nueva' },
      { field: 'dueDate', before: '2026-11-20', after: '2026-11-25' },
    ])
  })
  it('null frente a un valor cuenta como cambio', () => {
    expect(diffMoodleFields(a, { ...a, dueDate: null })).toEqual([{ field: 'dueDate', before: '2026-11-20', after: null }])
  })
})
