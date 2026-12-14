// =============================================================================
// services/course.service.ts — Reglas por curso de Moodle (D-07)
// =============================================================================
// GET /api/moodle/courses y PUT /api/moodle/courses/:code. Sustituyen a la
// variable MOODLE_COURSE_NAMES del .env: ahora la regla vive en la BD, por cuenta.
//   assign   → las tareas de ese curso van a `subjectId` (null = «Sin materia»).
//   recreate → la materia se vuelve a crear al importar.
// La ventana de borrar una materia (pantalla 27) las usa para su segunda pregunta.
// -----------------------------------------------------------------------------

import { DEFAULT_ACCOUNT_ID } from '../config/env.js'
import type { ICourseRepository } from '../repositories/course.repository.js'
import type { ISubjectRepository } from '../repositories/subject.repository.js'
import { VALID_COURSE_POLICIES, type CoursePolicy, type MoodleCourse } from '../types/index.js'
import { type AppError, ValidationError } from '../errors/AppError.js'
import { err, ok, type Result } from '../shared/result.js'

export const COURSE_CODE_MAX_LENGTH = 200

export class CourseService {
  constructor(
    private courseRepository: ICourseRepository,
    private subjectRepository: ISubjectRepository,
  ) {}

  async list(userId: string = DEFAULT_ACCOUNT_ID): Promise<Result<MoodleCourse[], AppError>> {
    return ok(await this.courseRepository.findAll(userId))
  }

  async put(code: unknown, dto: unknown, userId: string = DEFAULT_ACCOUNT_ID): Promise<Result<MoodleCourse, AppError>> {
    // El código viaja en la ruta: se valida como cualquier otra entrada.
    if (typeof code !== 'string' || code.trim() === '') {
      return err(new ValidationError('El código del curso es obligatorio.', 'code'))
    }
    const trimmedCode = code.trim()
    // eslint-disable-next-line no-control-regex
    if (trimmedCode.length > COURSE_CODE_MAX_LENGTH || /[\u0000-\u001f\u007f]/.test(trimmedCode)) {
      return err(new ValidationError(`El código del curso no es válido (máximo ${COURSE_CODE_MAX_LENGTH} caracteres, sin saltos de línea).`, 'code'))
    }

    if (typeof dto !== 'object' || dto === null || Array.isArray(dto)) {
      return err(new ValidationError('El cuerpo de la solicitud debe ser un objeto JSON.'))
    }
    const body = dto as Record<string, unknown>

    if (typeof body.policy !== 'string' || !VALID_COURSE_POLICIES.includes(body.policy as CoursePolicy)) {
      return err(new ValidationError(`policy debe ser uno de: ${VALID_COURSE_POLICIES.join(', ')}.`, 'policy'))
    }
    // subjectId es obligatorio como CLAVE: `null` significa «Sin materia»; omitirlo es un error.
    if (body.subjectId === undefined || (body.subjectId !== null && typeof body.subjectId !== 'string')) {
      return err(new ValidationError('subjectId debe ser el id de una materia o null («Sin materia»).', 'subjectId'))
    }
    if (body.subjectId !== null && !(await this.subjectRepository.findById(userId, body.subjectId))) {
      return err(new ValidationError(`La materia con id '${body.subjectId}' no existe.`, 'subjectId'))
    }

    return ok(
      await this.courseRepository.upsert(userId, {
        code: trimmedCode,
        subjectId: body.subjectId,
        policy: body.policy as CoursePolicy,
      }),
    )
  }
}
