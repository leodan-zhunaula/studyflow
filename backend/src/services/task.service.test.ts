import { beforeEach, describe, expect, it } from 'vitest'
import { InMemorySubjectRepository } from '../repositories/subject.repository.js'
import { InMemoryTaskRepository } from '../repositories/task.repository.js'
import { NotFoundError, ValidationError } from '../errors/AppError.js'
import type { CreateTaskDTO } from '../types/index.js'
import { TaskService, TITLE_MAX_LENGTH } from './task.service.js'

// Gracias a la inyección de dependencias, probamos el servicio con los
// repositorios EN MEMORIA: sin servidor, sin red, sin base de datos.
// Los repositorios traen datos semilla: materias 'web', 'bd', 'ing' y las
// tareas 'task-1' y 'task-2'.
let service: TaskService

beforeEach(() => {
  // Repositorios nuevos en cada prueba: ninguna prueba ensucia a otra.
  service = new TaskService(new InMemoryTaskRepository(), new InMemorySubjectRepository())
})

const validDto: CreateTaskDTO = { title: 'Estudiar SQL', subjectId: 'bd', priority: 'high', dueDate: '2026-11-01' }

describe('TaskService.createTask', () => {
  it('devuelve ok con la tarea creada', async () => {
    const result = await service.createTask(validDto)
    // `if (!result.ok)` estrecha el tipo: después, TypeScript sabe que existe `value`.
    if (!result.ok) throw new Error('se esperaba ok')
    expect(result.value.title).toBe('Estudiar SQL')
    expect(result.value.completed).toBe(false)
    expect(result.value.id).toBeTruthy()
  })

  it('título vacío → err ValidationError (400), sin lanzar', async () => {
    const result = await service.createTask({ ...validDto, title: '   ' })
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.error).toBeInstanceOf(ValidationError)
    expect(result.error.statusCode).toBe(400)
  })

  it('materia inexistente → err 400', async () => {
    const result = await service.createTask({ ...validDto, subjectId: 'no-existe' })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error.message).toContain('no-existe')
  })

  it('tipos incorrectos en el cuerpo → err 400 (no un 500)', async () => {
    const result = await service.createTask({ ...validDto, title: 123 } as unknown as CreateTaskDTO)
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error.statusCode).toBe(400)
  })

  it('fecha imposible (31 de febrero) → err 400', async () => {
    const result = await service.createTask({ ...validDto, dueDate: '2026-02-31' })
    expect(result.ok).toBe(false)
  })
})

describe('TaskService.getTaskById', () => {
  it('existente → ok', async () => {
    const result = await service.getTaskById('task-1')
    expect(result.ok).toBe(true)
  })

  it('inexistente → err NotFoundError (404)', async () => {
    const result = await service.getTaskById('fantasma')
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.error).toBeInstanceOf(NotFoundError)
    expect(result.error.statusCode).toBe(404)
  })
})

describe('TaskService.updateTask', () => {
  it('actualiza solo los campos enviados', async () => {
    const result = await service.updateTask('task-1', { dueDate: null })
    if (!result.ok) throw new Error('se esperaba ok')
    expect(result.value.dueDate).toBeNull()
    expect(result.value.title).toBe('Repasar conceptos de arquitectura en capas')
  })

  it('tarea inexistente → 404 aunque el cuerpo sea válido', async () => {
    const result = await service.updateTask('fantasma', { title: 'X' })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error.statusCode).toBe(404)
  })

  it('validar el cuerpo va ANTES que buscar la tarea', async () => {
    const result = await service.updateTask('fantasma', { priority: 'urgente' } as never)
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error.statusCode).toBe(400)
  })
})

describe('TaskService.toggleTaskCompleted y deleteTask', () => {
  it('toggle invierte completed', async () => {
    const first = await service.toggleTaskCompleted('task-1')
    const second = await service.toggleTaskCompleted('task-1')
    expect(first.ok && first.value.completed).toBe(true)
    expect(second.ok && second.value.completed).toBe(false)
  })

  it('borrar dos veces: la segunda es 404', async () => {
    expect((await service.deleteTask('task-2')).ok).toBe(true)
    const again = await service.deleteTask('task-2')
    expect(again.ok).toBe(false)
    if (!again.ok) expect(again.error.statusCode).toBe(404)
  })
})

// Regla de negocio: para poder borrar una materia con tareas, primero hay que
// MOVER sus tareas a otra materia. Este método las mueve todas de una vez.
describe('TaskService.reassignSubject', () => {
  it('mueve todas las tareas de una materia a otra y dice cuántas movió', async () => {
    await service.createTask({ ...validDto, subjectId: 'ing' }) // 'ing' ya tenía task-1
    const result = await service.reassignSubject({ fromSubjectId: 'ing', toSubjectId: 'web' })
    expect(result).toEqual({ ok: true, value: { moved: 2 } })

    const remaining = await service.getAllTasks({ subjectId: 'ing' })
    expect(remaining.ok && remaining.value).toHaveLength(0)
  })

  it('materia origen sin tareas → ok con moved 0', async () => {
    expect(await service.reassignSubject({ fromSubjectId: 'web', toSubjectId: 'bd' })).toEqual({
      ok: true,
      value: { moved: 0 },
    })
  })

  it('misma materia en origen y destino → 400', async () => {
    const result = await service.reassignSubject({ fromSubjectId: 'ing', toSubjectId: 'ing' })
    expect(!result.ok && result.error.statusCode).toBe(400)
  })

  it('materia origen inexistente → 404', async () => {
    const result = await service.reassignSubject({ fromSubjectId: 'fantasma', toSubjectId: 'web' })
    expect(!result.ok && result.error.statusCode).toBe(404)
  })

  it('materia destino inexistente → 400 y no mueve nada', async () => {
    const result = await service.reassignSubject({ fromSubjectId: 'ing', toSubjectId: 'fantasma' })
    expect(!result.ok && result.error.statusCode).toBe(400)
    const stillThere = await service.getAllTasks({ subjectId: 'ing' })
    expect(stillThere.ok && stillThere.value).toHaveLength(1)
  })

  it('cuerpo con tipos incorrectos → 400', async () => {
    const result = await service.reassignSubject({ fromSubjectId: 1, toSubjectId: 'web' } as never)
    expect(!result.ok && result.error.statusCode).toBe(400)
  })
})

describe('TaskService v0.4: materia y hora opcionales', () => {
  it('subjectId vacío (\'\') se guarda como null («Sin materia»)', async () => {
    const result = await service.createTask({ title: 'A', subjectId: '' })
    if (!result.ok) throw new Error('se esperaba ok')
    expect(result.value.subjectId).toBeNull()
  })

  it('hora sin fecha → err 400', async () => {
    const result = await service.createTask({ title: 'A', dueTime: '10:00' })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error.statusCode).toBe(400)
  })

  it('hora con formato inválido → err 400 (24:00, 9:30, 12:60)', async () => {
    for (const dueTime of ['24:00', '9:30', '12:60']) {
      const result = await service.createTask({ title: 'A', dueDate: '2026-11-01', dueTime })
      expect(result.ok, dueTime).toBe(false)
    }
  })

  it('quitar solo la hora deja la fecha (vence al final del día)', async () => {
    const result = await service.updateTask('task-1', { dueTime: null })
    if (!result.ok) throw new Error('se esperaba ok')
    expect(result.value).toMatchObject({ dueDate: '2026-10-30', dueTime: null })
  })

  it('quitar la fecha quita también la hora', async () => {
    const result = await service.updateTask('task-1', { dueDate: '' })
    if (!result.ok) throw new Error('se esperaba ok')
    expect(result.value).toMatchObject({ dueDate: null, dueTime: null })
  })

  it('quitar la fecha y poner una hora a la vez → err 400', async () => {
    const result = await service.updateTask('task-1', { dueDate: null, dueTime: '10:00' })
    expect(result.ok).toBe(false)
  })
})

describe('TaskService: título de máximo 250 caracteres (decisión de Leo, 2026-12-14)', () => {
  const exactly = 'a'.repeat(TITLE_MAX_LENGTH)
  const tooLong = 'a'.repeat(TITLE_MAX_LENGTH + 1)

  it('acepta un título de exactamente 250 caracteres (borde)', async () => {
    expect(TITLE_MAX_LENGTH).toBe(250)
    const result = await service.createTask({ title: exactly })
    expect(result.ok).toBe(true)
  })

  it('crear con 251 caracteres → 400 con field "title"', async () => {
    const result = await service.createTask({ title: tooLong })
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.error.statusCode).toBe(400)
    expect(result.error.field).toBe('title')
    expect(result.error.message).toContain('250')
  })

  it('los espacios de los extremos no cuentan: se recorta antes de medir', async () => {
    const result = await service.createTask({ title: `   ${exactly}   ` })
    expect(result.ok).toBe(true)
  })

  it('editar con 251 caracteres → 400 y la tarea no cambia', async () => {
    const result = await service.updateTask('task-1', { title: tooLong })
    expect(result.ok).toBe(false)
    const unchanged = await service.getTaskById('task-1')
    if (!unchanged.ok) throw new Error('se esperaba ok')
    expect(unchanged.value.title).toBe('Repasar conceptos de arquitectura en capas')
  })
})
