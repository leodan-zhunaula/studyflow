import { describe, expect, it } from 'vitest'
import { describeCreatedTask } from './taskNotice'

describe('describeCreatedTask', () => {
  it('sin materia ni fecha', () => {
    expect(describeCreatedTask({ subjectId: null, dueDate: null })).toBe(
      'Tarea creada sin materia ni fecha. Aparece en «Sin fecha»; añade los detalles cuando quieras.',
    )
  })

  it('solo sin materia', () => {
    expect(describeCreatedTask({ subjectId: null, dueDate: '2026-11-20' })).toContain('sin materia. Aparece en «Sin materia»')
  })

  it('solo sin fecha', () => {
    expect(describeCreatedTask({ subjectId: 'bd', dueDate: null })).toContain('sin fecha. Aparece en «Sin fecha»')
  })

  it('una tarea completa no necesita aviso', () => {
    expect(describeCreatedTask({ subjectId: 'bd', dueDate: '2026-11-20' })).toBeNull()
  })
})
