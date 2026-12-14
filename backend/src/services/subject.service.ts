// =============================================================================
// services/subject.service.ts — Lógica de Negocio (Materias / Etiquetas)
// =============================================================================
// Igual que TaskService: los errores esperados se DEVUELVEN como Result
// (ver shared/result.ts) en vez de lanzarse.
// -----------------------------------------------------------------------------

import { randomUUID } from 'node:crypto'
import { DEFAULT_ACCOUNT_ID } from '../config/env.js'
import type { ISubjectRepository } from '../repositories/subject.repository.js'
import type { ITaskRepository } from '../repositories/task.repository.js'
import type { ICourseRepository } from '../repositories/course.repository.js'
import type { IReviewRepository } from '../repositories/review.repository.js'
import {
  type CreateSubjectDTO,
  type DeleteSubjectOptions,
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
    // Opcionales (Revisión v0.4): al borrar una materia se limpian sus avisos y reglas.
    private reviewRepository?: IReviewRepository,
    private courseRepository?: ICourseRepository,
  ) {}

  async getAllSubjects(userId: string = DEFAULT_ACCOUNT_ID): SubjectResult<Subject[]> {
    return ok(await this.subjectRepository.findAll(userId))
  }

  async getSubjectById(id: string, userId: string = DEFAULT_ACCOUNT_ID): SubjectResult<Subject> {
    const subject = await this.subjectRepository.findById(userId, id)
    if (!subject) {
      return err(new NotFoundError(`No existe una materia/etiqueta con el id: '${id}'`))
    }
    return ok(subject)
  }

  // El nombre es único POR CUENTA sin distinguir mayúsculas: "Redes" y "redes"
  // serían la misma materia. La base de datos tendrá la misma regla (índice
  // único sobre (user_id, lower(name))); comprobarlo aquí da un 409 claro.
  private async nameTaken(userId: string, name: string, exceptId?: string): Promise<boolean> {
    const all = await this.subjectRepository.findAll(userId)
    return all.some((s) => s.id !== exceptId && s.name.toLowerCase() === name.toLowerCase())
  }

  // `moodleCourseCode` NO viene del cuerpo HTTP (el controlador solo pasa `dto`):
  // lo pone la sincronización de Moodle.
  async createSubject(
    dto: CreateSubjectDTO,
    userId: string = DEFAULT_ACCOUNT_ID,
    moodleCourseCode: string | null = null,
  ): SubjectResult<Subject> {
    const valid = validateFieldTypes(dto)
    if (!valid.ok) return valid

    const trimmedName = dto.name?.trim()
    if (!trimmedName) {
      return err(new ValidationError('El nombre de la materia o etiqueta es obligatorio.'))
    }
    if (await this.nameTaken(userId, trimmedName)) {
      return err(new ConflictError(`Ya existe una materia llamada «${trimmedName}».`))
    }

    const newSubject: Subject = {
      // UUID completo: es el tipo de la columna `id` en PostgreSQL.
      id: randomUUID(),
      name: trimmedName,
      color: dto.color ?? randomColor(),
      moodleCourseCode,
    }

    return ok(await this.subjectRepository.create(userId, newSubject))
  }

  // Liga una materia ya existente a un código de curso de Moodle (la adopta la
  // sincronización cuando el nombre coincide). No se expone por HTTP.
  async setMoodleCourseCode(id: string, code: string, userId: string = DEFAULT_ACCOUNT_ID): SubjectResult<Subject> {
    const updated = await this.subjectRepository.update(userId, id, { moodleCourseCode: code })
    if (!updated) return err(new NotFoundError(`No se encontró la materia con id '${id}'`))
    return ok(updated)
  }

  async updateSubject(id: string, dto: UpdateSubjectDTO, userId: string = DEFAULT_ACCOUNT_ID): SubjectResult<Subject> {
    const valid = validateFieldTypes(dto)
    if (!valid.ok) return valid

    const existing = await this.getSubjectById(id, userId)
    if (!existing.ok) return existing

    const updates: Partial<Subject> = {}

    if (dto.name !== undefined) {
      const trimmed = dto.name.trim()
      if (!trimmed) {
        return err(new ValidationError('El nombre no puede quedar vacío.'))
      }
      if (await this.nameTaken(userId, trimmed, id)) {
        return err(new ConflictError(`Ya existe una materia llamada «${trimmed}».`))
      }
      updates.name = trimmed
    }

    if (dto.color !== undefined) {
      updates.color = dto.color
    }

    const updated = await this.subjectRepository.update(userId, id, updates)
    if (!updated) {
      return err(new NotFoundError(`No se pudo actualizar la materia con id '${id}'`))
    }
    return ok(updated)
  }

  // Borrar una materia (reglas v0.4 · 4). Sin opción, una materia con tareas
  // NO se borra (409): la app muestra entonces la ventana con Fusionar /
  // Reasignar / Dejar sin materia / Cancelar, y repite la petición con la
  // opción elegida. "Reasignar tarea por tarea" no necesita nada aquí: se hace
  // con PUT /api/tasks/:id y después se borra la materia ya vacía.
  async deleteSubject(
    id: string,
    options: DeleteSubjectOptions = {},
    userId: string = DEFAULT_ACCOUNT_ID,
  ): SubjectResult<void> {
    // 1. ¿Existe en esta cuenta? Si no, 404 (comprobarlo primero da el mensaje más útil).
    const existing = await this.getSubjectById(id, userId)
    if (!existing.ok) return existing

    // 2. Validar la opción ANTES de tocar nada: si la materia destino no
    // existe en esta cuenta, no debe moverse ninguna tarea.
    if (options.tasks === 'merge') {
      if (typeof options.intoSubjectId !== 'string' || !options.intoSubjectId) {
        return err(new ValidationError("Para fusionar indica la materia destino con 'into'."))
      }
      if (options.intoSubjectId === id) {
        return err(new ValidationError('No se puede fusionar una materia consigo misma.'))
      }
      if (!(await this.subjectRepository.findById(userId, options.intoSubjectId))) {
        return err(new ValidationError(`La materia destino con id '${options.intoSubjectId}' no existe.`))
      }
    }

    // 3. ¿Tiene tareas (pendientes o completadas)?
    const tasks = await this.taskRepository.findAll(userId, { subjectId: id })
    if (tasks.length > 0) {
      if (options.tasks === 'merge') {
        await this.taskRepository.reassignSubject(userId, id, options.intoSubjectId)
      } else if (options.tasks === 'unassign') {
        await this.taskRepository.unassignSubject(userId, id)
      } else {
        // Sin opción: 409 Conflict y no cambia nada (igual que la llave foránea
        // `ON DELETE RESTRICT` de PostgreSQL, que sigue protegiendo la BD).
        const n = tasks.length
        return err(
          new ConflictError(
            `«${existing.value.name}» tiene ${n} tarea${n === 1 ? '' : 's'}. ` +
              'Elige qué hacer con ellas: fusionar con otra materia, reasignarlas o dejarlas sin materia.',
          ),
        )
      }
    }
    // NOTA (revisión honesta): mover las tareas y borrar la materia son DOS
    // sentencias, no una transacción. Si el borrado fallara justo después, las
    // tareas ya estarían movidas y la materia seguiría ahí, vacía: no se pierde
    // nada y basta con repetir el borrado. Una transacción llegará cuando el
    // repositorio la soporte (hito de cuentas).

    const deleted = await this.subjectRepository.delete(userId, id)
    if (!deleted) {
      return err(new NotFoundError(`No se encontró la materia con id '${id}'`))
    }
    // Sus avisos de Revisión y las reglas de curso que apuntaban a ella (en
    // PostgreSQL ya lo hacen las llaves foráneas; en memoria, estas líneas).
    await this.reviewRepository?.removeForSubject(userId, id)
    await this.courseRepository?.clearSubject(userId, id)
    return ok(undefined)
  }
}
