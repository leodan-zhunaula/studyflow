import { beforeEach, describe, expect, it } from 'vitest'
import { InMemorySubjectRepository } from '../repositories/subject.repository.js'
import type { CreateSubjectDTO } from '../types/index.js'
import { SubjectService } from './subject.service.js'

let service: SubjectService

beforeEach(() => {
  service = new SubjectService(new InMemorySubjectRepository())
})

describe('SubjectService', () => {
  it('crear con nombre válido → ok, con color por defecto si no se envía', async () => {
    const result = await service.createSubject({ name: '  Redes  ' })
    if (!result.ok) throw new Error('se esperaba ok')
    expect(result.value.name).toBe('Redes')
    expect(result.value.color).not.toBe('')
  })

  it('nombre vacío → err 400', async () => {
    const result = await service.createSubject({ name: '' })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error.statusCode).toBe(400)
  })

  it('nombre que no es texto → err 400 (antes era un 500)', async () => {
    const result = await service.createSubject({ name: 42 } as unknown as CreateSubjectDTO)
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error.statusCode).toBe(400)
  })

  it('actualizar una materia inexistente → 404', async () => {
    const result = await service.updateSubject('fantasma', { name: 'X' })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error.statusCode).toBe(404)
  })

  it('borrar existente → ok; inexistente → 404', async () => {
    expect((await service.deleteSubject('web')).ok).toBe(true)
    const again = await service.deleteSubject('web')
    expect(again.ok).toBe(false)
  })
})
