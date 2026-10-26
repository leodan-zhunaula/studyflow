// =============================================================================
// services/subject.service.ts — Lógica de Negocio (Materias / Etiquetas)
// =============================================================================
// Igual que TaskService: los errores esperados se DEVUELVEN como Result
// (ver shared/result.ts) en vez de lanzarse.
// -----------------------------------------------------------------------------

import { randomUUID } from 'node:crypto'
import type { ISubjectRepository } from '../repositories/subject.repository.js'
import type { ITaskRepository } from '../repositories/task.repository.js'
import {
  type CreateSubjectDTO,
  type Subject,
  type SubjectColor,
  type UpdateSubjectDTO,
  VALID_SUBJECT_COLORS,
} from '../types/index.js'
import { type AppError, ConflictError, NotFoundError, ValidationError } from '../errors/AppError.js'
import { err, ok, type Result } from '../shared/result.js'

type SubjectResult<T> = Promise<Result<T, AppError>>

function randomColor(): SubjectColor {
  return VALID_SUBJECT_COLORS[Math.floor(Math.random() * VALID_SUBJECT_COLORS.length)]
}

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
  if (body.color !== undefined && !VALID_SUBJECT_COLORS.includes(body.color as SubjectColor)) {
    return err(
      new ValidationError(`El color debe ser uno de: ${VALID_SUBJECT_COLORS.join(', ')}.`),
    )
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

  // El nombre es único sin distinguir mayúsculas: "Redes" y "redes" serían la
  // misma materia. La base de datos tendrá la misma regla (índice único sobre
  // lower(name)); comprobarlo aquí da un 409 claro en vez de un error de SQL.
  private async nameTaken(name: string, exceptId?: string): Promise<boolean> {
    const all = await this.subjectRepository.findAll()
    return all.some((s) => s.id !== exceptId && s.name.toLowerCase() === name.toLowerCase())
  }

  async createSubject(dto: CreateSubjectDTO): SubjectResult<Subject> {
    const valid = validateFieldTypes(dto)
    if (!valid.ok) return valid

    const trimmedName = dto.name?.trim()
    if (!trimmedName) {
      return err(new ValidationError('El nombre de la materia o etiqueta es obligatorio.'))
    }
    if (await this.nameTaken(trimmedName)) {
      return err(new ConflictError(`Ya existe una materia llamada «${trimmedName}».`))
    }

    const newSubject: Subject = {
      // UUID completo: es el tipo de la columna `id` en PostgreSQL.
      id: randomUUID(),
      name: trimmedName,
      color: dto.color ?? randomColor(),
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
      if (await this.nameTaken(trimmed, id)) {
        return err(new ConflictError(`Ya existe una materia llamada «${trimmed}».`))
      }
      updates.name = trimmed
    }

    if (dto.color !== undefined) {
      updates.color = dto.color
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
