// =============================================================================
// services/subject.service.ts — Lógica de Negocio (Materias / Etiquetas)
// =============================================================================
// Igual que TaskService: los errores esperados se DEVUELVEN como Result
// (ver shared/result.ts) en vez de lanzarse.
// -----------------------------------------------------------------------------

import { randomUUID } from 'node:crypto'
import type { ISubjectRepository } from '../repositories/subject.repository.js'
import type { ITaskRepository } from '../repositories/task.repository.js'
import type { CreateSubjectDTO, Subject, UpdateSubjectDTO } from '../types/index.js'
import { type AppError, ConflictError, NotFoundError, ValidationError } from '../errors/AppError.js'
import { err, ok, type Result } from '../shared/result.js'

type SubjectResult<T> = Promise<Result<T, AppError>>

const DEFAULT_COLORS = [
  'bg-blue-500/20 text-blue-300 border-blue-500/30',
  'bg-cyan-500/20 text-cyan-300 border-cyan-500/30',
  'bg-indigo-500/20 text-indigo-300 border-indigo-500/30',
  'bg-emerald-500/20 text-emerald-300 border-emerald-500/30',
  'bg-purple-500/20 text-purple-300 border-purple-500/30',
  'bg-rose-500/20 text-rose-300 border-rose-500/30',
]

// Mismo problema que en TaskService: los tipos no existen en tiempo de
// ejecución. Sin esto, { "name": 123 } haría fallar `.trim()` con un 500.
function validateFieldTypes(dto: unknown): Result<void, ValidationError> {
  if (typeof dto !== 'object' || dto === null || Array.isArray(dto)) {
    return err(new ValidationError('El cuerpo de la solicitud debe ser un objeto JSON.'))
  }
  const body = dto as Record<string, unknown>
  for (const field of ['name', 'color']) {
    if (body[field] !== undefined && typeof body[field] !== 'string') {
      return err(new ValidationError(`El campo '${field}' debe ser texto.`))
    }
  }
  return ok(undefined)
}

export class SubjectService {
  // Necesitamos también las tareas para proteger la INTEGRIDAD REFERENCIAL:
  // no se puede borrar una materia a la que todavía apuntan tareas.
  constructor(
    private subjectRepository: ISubjectRepository,
    private taskRepository: ITaskRepository,
  ) {}

  async getAllSubjects(): SubjectResult<Subject[]> {
    return ok(await this.subjectRepository.findAll())
  }

  async getSubjectById(id: string): SubjectResult<Subject> {
    const subject = await this.subjectRepository.findById(id)
    if (!subject) {
      return err(new NotFoundError(`No existe una materia/etiqueta con el id: '${id}'`))
    }
    return ok(subject)
  }

  async createSubject(dto: CreateSubjectDTO): SubjectResult<Subject> {
    const valid = validateFieldTypes(dto)
    if (!valid.ok) return valid

    const trimmedName = dto.name?.trim()
    if (!trimmedName) {
      return err(new ValidationError('El nombre de la materia o etiqueta es obligatorio.'))
    }

    const newSubject: Subject = {
      id: randomUUID().slice(0, 8),
      name: trimmedName,
      color: dto.color?.trim() || DEFAULT_COLORS[Math.floor(Math.random() * DEFAULT_COLORS.length)],
    }

    return ok(await this.subjectRepository.create(newSubject))
  }

  async updateSubject(id: string, dto: UpdateSubjectDTO): SubjectResult<Subject> {
    const valid = validateFieldTypes(dto)
    if (!valid.ok) return valid

    const existing = await this.getSubjectById(id)
    if (!existing.ok) return existing

    const updates: Partial<Subject> = {}

    if (dto.name !== undefined) {
      const trimmed = dto.name.trim()
      if (!trimmed) {
        return err(new ValidationError('El nombre no puede quedar vacío.'))
      }
      updates.name = trimmed
    }

    if (dto.color !== undefined) {
      updates.color = dto.color.trim()
    }

    const updated = await this.subjectRepository.update(id, updates)
    if (!updated) {
      return err(new NotFoundError(`No se pudo actualizar la materia con id '${id}'`))
    }
    return ok(updated)
  }

  async deleteSubject(id: string): SubjectResult<void> {
    // 1. ¿Existe? Si no, 404 (comprobarlo primero da el mensaje más útil).
    const existing = await this.getSubjectById(id)
    if (!existing.ok) return existing

    // 2. ¿Tiene tareas (pendientes o completadas)? Entonces 409 Conflict.
    // Antes se borraba igual y las tareas quedaban "huérfanas": apuntaban a
    // una materia inexistente y luego no se podían editar (400 al guardar).
    // Es lo mismo que hará PostgreSQL con una llave foránea `ON DELETE RESTRICT`.
    const tasks = await this.taskRepository.findAll({ subjectId: id })
    if (tasks.length > 0) {
      const n = tasks.length
      return err(
        new ConflictError(
          `No se puede borrar «${existing.value.name}»: tiene ${n} tarea${n === 1 ? '' : 's'}. ` +
            'Reasigna sus tareas a otra materia (o crea una nueva) y vuelve a intentarlo.',
        ),
      )
    }

    const deleted = await this.subjectRepository.delete(id)
    if (!deleted) {
      return err(new NotFoundError(`No se encontró la materia con id '${id}'`))
    }
    return ok(undefined)
  }
}
