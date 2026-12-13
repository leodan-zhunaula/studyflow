import { beforeEach, describe, expect, it } from 'vitest'
import { DEFAULT_ACCOUNT_ID } from '../config/env.js'
import { InMemorySubjectRepository } from '../repositories/subject.repository.js'
import { InMemoryTaskRepository } from '../repositories/task.repository.js'
import { type CreateSubjectDTO, type SubjectColor, VALID_SUBJECT_COLORS } from '../types/index.js'
import { SubjectService } from './subject.service.js'

// Datos semilla: materias 'web', 'bd', 'ing'; la tarea 'task-1' es de 'ing'
// y 'task-2' de 'bd'. 'web' no tiene tareas.
let service: SubjectService
let tasks: InMemoryTaskRepository

beforeEach(() => {
  tasks = new InMemoryTaskRepository()
  service = new SubjectService(new InMemorySubjectRepository(), tasks)
})

describe('SubjectService', () => {
  it('crear con nombre válido → ok, con color por defecto si no se envía', async () => {
    const result = await service.createSubject({ name: '  Redes  ' })
    if (!result.ok) throw new Error('se esperaba ok')
    expect(result.value.name).toBe('Redes')
    expect(VALID_SUBJECT_COLORS).toContain(result.value.color)
  })

  it('color que no está en la lista (p. ej. clases de Tailwind) → err 400', async () => {
    const result = await service.createSubject({
      name: 'Redes',
      color: 'bg-blue-500/20' as unknown as SubjectColor,
    })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error.statusCode).toBe(400)
  })

  it('nombre repetido sin importar mayúsculas → err 409', async () => {
    const result = await service.createSubject({ name: 'bases de datos' })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error.statusCode).toBe(409)
  })

  it('renombrar a un nombre ya usado → 409; a su propio nombre → ok', async () => {
    const taken = await service.updateSubject('web', { name: 'Bases de Datos' })
    expect(taken.ok).toBe(false)
    if (!taken.ok) expect(taken.error.statusCode).toBe(409)
    expect((await service.updateSubject('web', { name: 'desarrollo web' })).ok).toBe(true)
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

  it('borrar existente sin tareas → ok; inexistente → 404', async () => {
    expect((await service.deleteSubject('web')).ok).toBe(true)
    const again = await service.deleteSubject('web')
    expect(again.ok).toBe(false)
    if (!again.ok) expect(again.error.statusCode).toBe(404)
  })

  // Regresión: borrar 'ing' dejaba 'task-1' apuntando a una materia
  // inexistente, y al editarla el backend respondía 400.
  it('borrar una materia CON tareas → err 409 y la materia sigue existiendo', async () => {
    const result = await service.deleteSubject('ing')
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.error.statusCode).toBe(409)
      expect(result.error.message).toContain('1 tarea')
    }
    expect((await service.getSubjectById('ing')).ok).toBe(true)
  })
})

describe('SubjectService.deleteSubject v0.4 (fusionar o dejar sin materia)', () => {
  it("'merge' mueve las tareas a la materia destino y borra la original", async () => {
    expect((await service.deleteSubject('ing', { tasks: 'merge', intoSubjectId: 'web' })).ok).toBe(true)
    expect((await tasks.findById(DEFAULT_ACCOUNT_ID, 'task-1'))?.subjectId).toBe('web')
    expect((await service.getSubjectById('ing')).ok).toBe(false)
  })

  it("'unassign' deja las tareas «Sin materia» y borra la original", async () => {
    expect((await service.deleteSubject('ing', { tasks: 'unassign' })).ok).toBe(true)
    expect((await tasks.findById(DEFAULT_ACCOUNT_ID, 'task-1'))?.subjectId).toBeNull()
  })

  it("'merge' con destino inexistente → 400 y NO mueve ninguna tarea", async () => {
    const result = await service.deleteSubject('ing', { tasks: 'merge', intoSubjectId: 'nope' })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error.statusCode).toBe(400)
    expect((await tasks.findById(DEFAULT_ACCOUNT_ID, 'task-1'))?.subjectId).toBe('ing')
    expect((await service.getSubjectById('ing')).ok).toBe(true)
  })

  it('una materia sin tareas se borra con cualquier opción', async () => {
    expect((await service.deleteSubject('web', { tasks: 'unassign' })).ok).toBe(true)
  })
})
