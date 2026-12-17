// =============================================================================
// services/task.service.ts — Lógica de Negocio (Tareas)
// =============================================================================
// ¿QUÉ HACE ESTE SERVICIO?
// 1. Aplica validaciones de reglas de negocio (ej. título obligatorio, materia válida).
// 2. Protege la integridad referencial: una tarea NO se puede crear con una materia inexistente.
// 3. Genera identificadores (UUID) y marcas de tiempo (`createdAt`, `updatedAt`).
// 4. DEVUELVE un Result: `ok(tarea)` si todo fue bien o `err(ValidationError /
//    NotFoundError)` si no. Ya no lanza (`throw`) los errores esperados; el
//    controlador decide qué respuesta HTTP corresponde a cada caso.
// -----------------------------------------------------------------------------

import { randomUUID } from 'node:crypto'
import { DEFAULT_ACCOUNT_ID } from '../config/env.js'
import type { ITaskRepository } from '../repositories/task.repository.js'
import type { ISubjectRepository } from '../repositories/subject.repository.js'
import type { IReviewRepository } from '../repositories/review.repository.js'
import type { ISettingsRepository } from '../repositories/settings.repository.js'
import type { ITaskChangeRepository } from '../repositories/taskChange.repository.js'
import { VALID_PRIORITIES } from '../types/index.js'
import { parseWith } from '../schemas/common.js'
import { isValidDate, taskBodySchema } from '../schemas/task.schema.js'
import type {
  CreateTaskDTO,
  Priority,
  ReassignSubjectDTO,
  Task,
  TaskChange,
  TaskFilters,
  TaskResponse,
  UpdateTaskDTO,
} from '../types/index.js'
import { completionPatch } from './completion.rules.js'
import { descriptionExceedsLimit, DESCRIPTION_TOO_LONG } from './description.rules.js'
import { DEFAULT_TIMEZONE, isValidTimeZone } from './moodle.time.js'
import { validateReminderAt, validateReminders } from './reminder.rules.js'
import { buildMineRows, fieldValuesOf, MAX_VERSIONS_PER_TASK, planRevert, type FieldValues } from './taskChange.rules.js'
import { type AppError, ConflictError, NotFoundError, ValidationError } from '../errors/AppError.js'
import { err, ok, type Result } from '../shared/result.js'

// Atajo para no repetir el tipo de error en cada firma.
type TaskResult<T> = Promise<Result<T, AppError>>

// Fecha en formato 'AAAA-MM-DD' (lo que envía un <input type="date">)
const DATE_FORMAT = /^\d{4}-\d{2}-\d{2}$/

// Hora 'HH:MM' de 00:00 a 23:59 (lo que envía un <input type="time">). La
// expresión ya rechaza 24:00 o 12:60, así que no hace falta más comprobación.
const TIME_FORMAT = /^([01]\d|2[0-3]):[0-5]\d$/

// En el JSON, "sin valor" puede llegar como null o como '' (un input vacío).
// Lo convertimos siempre a null: una sola forma de decir "no hay".
function emptyToNull(value: string | null | undefined): string | null {
  return value ? value : null
}

// -----------------------------------------------------------------------------
// Validación de TIPOS en tiempo de ejecución
// -----------------------------------------------------------------------------
// Los tipos de TypeScript (CreateTaskDTO, UpdateTaskDTO) desaparecen al
// compilar: NO protegen contra lo que llega por HTTP. Un cliente podría enviar
// { "title": 123 } y, sin esta comprobación, `title.trim()` lanzaría un
// TypeError que terminaría en un 500 en vez de un 400 con un mensaje claro.
// Aquí solo revisamos los campos que vienen; si son obligatorios lo decide
// cada método (crear exige título y materia; actualizar no).
// Devuelve `ok(undefined)` si todo está bien: `void` = "no hay valor útil".
// La comprobación de forma y tipos vive en schemas/task.schema.ts (Zod).
function validateFieldTypes(dto: unknown): Result<void, ValidationError> {
  const parsed = parseWith(taskBodySchema, dto, { withField: ['reminders', 'reminderAt'] })
  return parsed.ok ? ok(undefined) : parsed
}

// Una hora sin día no tiene sentido ("¿a las 10:00 de qué día?"). La BD tiene
// el mismo CHECK; comprobarlo aquí da un 400 con un mensaje claro.
// Longitud máxima del título (decisión de Leo, 2026-12-14). Se cuenta con
// `.length` de JavaScript, igual que el `maxLength` del <input> del frontend,
// para que los dos lados midan lo mismo. Las tareas de Moodle se recortan al
// importarlas (moodle.service.ts) para que siempre se puedan editar.
export const TITLE_MAX_LENGTH = 250
const TITLE_TOO_LONG = `El título no puede tener más de ${TITLE_MAX_LENGTH} caracteres.`

const TIME_WITHOUT_DATE = 'No se puede poner una hora de entrega sin fecha. Elige primero el día.'


export class TaskService {
  // Inyectamos ambos repositorios:
  // Necesitamos `subjectRepository` para verificar que la materia asignada exista.
  constructor(
    private taskRepository: ITaskRepository,
    private subjectRepository: ISubjectRepository,
    // Reloj INYECTADO: las pruebas pasan uno fijo para comprobar el plazo de 2 días.
    private now: () => Date = () => new Date(),
    // Revisión v0.4 (opcional para no romper pruebas antiguas que no la usan).
    private reviewRepository?: IReviewRepository,
    // CP-010: la zona horaria (Settings.timezone) decide la fecha límite del recordatorio.
    private settingsRepository?: ISettingsRepository,
    // Hito 5 («Mis cambios»).
    private taskChangeRepository?: ITaskChangeRepository,
  ) {}

  // Zona horaria de la cuenta; si falta o no es válida, la de por defecto (D-03).
  private async timeZoneOf(userId: string): Promise<string> {
    const timezone = (await this.settingsRepository?.getByUserId(userId))?.timezone
    return timezone && isValidTimeZone(timezone) ? timezone : DEFAULT_TIMEZONE
  }

  // Añade `hasLocalChanges` (solo tiene sentido en tareas importadas con historial).
  private async withLocalChanges(userId: string, tasks: Task[]): Promise<TaskResponse[]> {
    const withHistory = (await this.taskChangeRepository?.findTaskIdsWithChanges(userId)) ?? new Set<string>()
    return tasks.map((task) => ({ ...task, hasLocalChanges: task.source === 'moodle' && withHistory.has(task.id) }))
  }

  private async withLocalChange(userId: string, task: Task): Promise<TaskResponse> {
    return (await this.withLocalChanges(userId, [task]))[0]
  }

  // Listar no tiene errores esperados: siempre ok (si la BD se cae, eso es un
  // error INESPERADO y sigue lanzándose hasta el errorHandler).
  async getAllTasks(filters?: TaskFilters, userId: string = DEFAULT_ACCOUNT_ID): TaskResult<TaskResponse[]> {
    const tasks = await this.taskRepository.findAll(userId, filters)
    // Las que «ya no están en Moodle» esperan en Revisión y no salen en la lista
    // (REQUISITOS v0.4 · 5) hasta que el estudiante decida.
    const hidden = (await this.reviewRepository?.findOpenTaskIds(userId, 'missing')) ?? new Set<string>()
    return ok(await this.withLocalChanges(userId, hidden.size === 0 ? tasks : tasks.filter((task) => !hidden.has(task.id))))
  }

  // Sin `hasLocalChanges`: lo usan los demás métodos por dentro. La API usa getTaskResponse.
  private async findTask(id: string, userId: string): TaskResult<Task> {
    const task = await this.taskRepository.findById(userId, id)
    if (!task) {
      return err(new NotFoundError('No se encontró la tarea.'))
    }
    return ok(task)
  }

  async getTaskById(id: string, userId: string = DEFAULT_ACCOUNT_ID): TaskResult<TaskResponse> {
    const task = await this.findTask(id, userId)
    if (!task.ok) return task
    return ok(await this.withLocalChange(userId, task.value))
  }

  async createTask(dto: CreateTaskDTO, userId: string = DEFAULT_ACCOUNT_ID): TaskResult<TaskResponse> {
    // Si la validación falló, devolvemos ESE MISMO resultado de error hacia
    // arriba. Es el equivalente explícito de lo que antes hacía `throw` solo.
    const valid = validateFieldTypes(dto)
    if (!valid.ok) return valid

    // 1. Regla de negocio: El título es obligatorio y no puede ser solo espacios
    const trimmedTitle = dto.title?.trim()
    if (!trimmedTitle) {
      return err(new ValidationError('El título de la tarea es obligatorio y no puede estar vacío.'))
    }
    if (trimmedTitle.length > TITLE_MAX_LENGTH) {
      return err(new ValidationError(TITLE_TOO_LONG, 'title'))
    }

    // 2. La materia es OPCIONAL (v0.4): sin ella, la tarea queda «Sin materia»
    // (subjectId null). Si viene, debe existir en esta cuenta.
    const subjectId = emptyToNull(dto.subjectId)
    if (subjectId !== null && !(await this.subjectRepository.findById(userId, subjectId))) {
      return err(new ValidationError(`La materia con id '${subjectId}' no existe.`))
    }

    // Fecha y hora opcionales; la hora necesita una fecha.
    const dueDate = emptyToNull(dto.dueDate)
    const dueTime = emptyToNull(dto.dueTime)
    if (dueTime !== null && dueDate === null) {
      return err(new ValidationError(TIME_WITHOUT_DATE))
    }

    // Descripción: máximo 3 000 caracteres al crear a mano (Q-05).
    const description = dto.description?.trim() ?? ''
    if (descriptionExceedsLimit(description)) {
      return err(new ValidationError(DESCRIPTION_TOO_LONG, 'description'))
    }

    // 3. Prioridad por defecto (su validez ya la comprobó validateFieldTypes)
    const priority = dto.priority ?? 'medium'

    // 4. Construimos la entidad completa. `createdAt` (reloj real, como siempre) es el límite inferior de reminderAt.
    const now = new Date().toISOString()

    // Recordatorios (CP-010): `reminders` (6 meses como máximo) y `reminderAt` (entre createdAt y la fecha límite).
    let reminders: number[] | null = null
    if (dto.reminders !== undefined) {
      const checked = validateReminders(dto.reminders)
      if (!checked.ok) return err(new ValidationError(checked.message, 'reminders'))
      reminders = checked.value
    }
    let reminderAt: string | null = null
    if (dto.reminderAt !== undefined) {
      const checked = validateReminderAt(dto.reminderAt, { createdAt: now, dueDate, dueTime, timeZone: await this.timeZoneOf(userId) })
      if (!checked.ok) return err(new ValidationError(checked.message, 'reminderAt'))
      reminderAt = checked.value
    }
    const newTask: Task = {
      id: randomUUID(),
      title: trimmedTitle,
      description,
      subjectId,
      priority,
      dueDate,
      dueTime,
      completed: false,
      // Lo que crea el usuario a mano es siempre 'manual' (sin UID externo).
      source: 'manual',
      externalUid: null,
      confirmedAt: null,
      reminders,
      reminderAt,
      completedAt: null,
      linkedToMoodle: false,
      moodleUpdatedAt: null,
      externalUrl: null,
      createdAt: now,
      updatedAt: now,
    }

    return ok(await this.withLocalChange(userId, await this.taskRepository.create(userId, newTask)))
  }

  async updateTask(id: string, dto: UpdateTaskDTO, userId: string = DEFAULT_ACCOUNT_ID): TaskResult<TaskResponse> {
    const valid = validateFieldTypes(dto)
    if (!valid.ok) return valid

    // Verificamos que la tarea exista en esta cuenta antes de intentar modificarla
    const existing = await this.findTask(id, userId)
    if (!existing.ok) return existing

    const updates: Partial<Task> = {}

    // Validar título si viene en la solicitud
    if (dto.title !== undefined) {
      const trimmed = dto.title.trim()
      if (!trimmed) {
        return err(new ValidationError('El título no puede quedar vacío.'))
      }
      if (trimmed.length > TITLE_MAX_LENGTH) {
        return err(new ValidationError(TITLE_TOO_LONG, 'title'))
      }
      updates.title = trimmed
    }

    if (dto.description !== undefined) {
      const description = dto.description.trim()
      // Solo se comprueba si la descripción CAMBIA: editar otro campo de una tarea de Moodle cuya
      // descripción ya supera 3 000 caracteres no debe fallar (Q-05).
      const unchanged = dto.description === existing.value.description || description === existing.value.description
      if (!unchanged && descriptionExceedsLimit(description, existing.value.description)) {
        return err(new ValidationError(DESCRIPTION_TOO_LONG, 'description'))
      }
      updates.description = description
    }

    // Materia: un id que exista en esta cuenta, o null/'' para dejarla «Sin materia».
    if (dto.subjectId !== undefined) {
      const subjectId = emptyToNull(dto.subjectId)
      if (subjectId !== null && !(await this.subjectRepository.findById(userId, subjectId))) {
        return err(new ValidationError(`La materia con id '${subjectId}' no existe.`))
      }
      updates.subjectId = subjectId
    }

    if (dto.priority !== undefined) {
      updates.priority = dto.priority
    }

    // Fecha y hora se validan JUNTAS, con el valor que tendrá la tarea después
    // de guardar (lo que llega o, si no llega, lo que ya tenía).
    if (dto.dueDate !== undefined) {
      updates.dueDate = emptyToNull(dto.dueDate)
    }
    if (dto.dueTime !== undefined) {
      updates.dueTime = emptyToNull(dto.dueTime)
    }
    const finalDate = updates.dueDate !== undefined ? updates.dueDate : existing.value.dueDate
    if (finalDate === null) {
      // Quitar la fecha quita también la hora. Pero pedir explícitamente una
      // hora sin fecha es un error del cliente: mejor avisar que ignorarlo.
      if (updates.dueTime) return err(new ValidationError(TIME_WITHOUT_DATE))
      if (existing.value.dueTime !== null) updates.dueTime = null
    }

    // Recordatorios (CP-010). `reminders`: lista de minutos o null. `reminderAt`: instante con zona.
    if (dto.reminders !== undefined) {
      const checked = validateReminders(dto.reminders)
      if (!checked.ok) return err(new ValidationError(checked.message, 'reminders'))
      updates.reminders = checked.value
    }
    // Si cambia la fecha o la hora, el recordatorio YA guardado debe seguir cabiendo antes del nuevo límite
    // (se rechaza en vez de ajustarlo en silencio).
    const dueChanged = dto.dueDate !== undefined || dto.dueTime !== undefined
    if (dto.reminderAt !== undefined || (dueChanged && existing.value.reminderAt !== null)) {
      const raw = dto.reminderAt !== undefined ? dto.reminderAt : existing.value.reminderAt
      const finalTime = updates.dueTime !== undefined ? updates.dueTime : existing.value.dueTime
      const checked = validateReminderAt(raw, {
        createdAt: existing.value.createdAt,
        dueDate: finalDate,
        dueTime: finalDate === null ? null : finalTime,
        timeZone: await this.timeZoneOf(userId),
      })
      if (!checked.ok) return err(new ValidationError(checked.message, 'reminderAt'))
      updates.reminderAt = checked.value
    }

    // Completar fija `completedAt` (a las 24 h se borra); desmarcar lo limpia. Marcar una ya completada no lo mueve.
    if (dto.completed !== undefined) {
      Object.assign(updates, completionPatch(existing.value.completed, dto.completed, this.now()))
    }

    const updated = await this.taskRepository.update(userId, id, updates)
    if (!updated) {
      return err(new NotFoundError('No se pudo actualizar la tarea: ya no existe.'))
    }

    await this.recordLocalChanges(userId, existing.value, updated)
    return ok(await this.withLocalChange(userId, updated))
  }

  // «Mis cambios» (hito 5): si el estudiante editó una tarea VINCULADA a Moodle, se guarda qué cambió.
  // Completarla borra el historial (CP-008). Las manuales y las desvinculadas no registran nada nuevo.
  private async recordLocalChanges(userId: string, before: Task, after: Task): Promise<void> {
    if (!this.taskChangeRepository) return
    if (after.completed) {
      if (!before.completed) await this.taskChangeRepository.removeForTask(userId, after.id)
      return
    }
    if (before.source !== 'moodle' || !before.linkedToMoodle) return
    const snapshot = (await this.taskRepository.findMoodleSnapshots(userId)).get(before.id)
    const moodle: FieldValues | null = snapshot ? fieldValuesOf(snapshot) : null
    const rows = buildMineRows(fieldValuesOf(before), fieldValuesOf(after), moodle)
    await this.taskChangeRepository.addVersion(userId, before.id, 'mine', rows, this.now().toISOString(), MAX_VERSIONS_PER_TASK)
  }

  async toggleTaskCompleted(id: string, userId: string = DEFAULT_ACCOUNT_ID): TaskResult<TaskResponse> {
    const existing = await this.findTask(id, userId)
    if (!existing.ok) return existing

    const updated = await this.taskRepository.update(
      userId,
      id,
      completionPatch(existing.value.completed, !existing.value.completed, this.now()),
    )
    // Antes era `updated!` (afirmar "no es null" sin comprobarlo). Si la tarea
    // se borra justo entre las dos operaciones, ahora devolvemos un 404 claro.
    if (!updated) {
      return err(new NotFoundError('No se encontró la tarea.'))
    }
    await this.recordLocalChanges(userId, existing.value, updated)
    return ok(await this.withLocalChange(userId, updated))
  }

  // «Mis cambios» (pantalla 26): historial de la tarea, lo más reciente primero.
  async getTaskChanges(id: string, userId: string = DEFAULT_ACCOUNT_ID): TaskResult<TaskChange[]> {
    const existing = await this.findTask(id, userId)
    if (!existing.ok) return existing
    return ok((await this.taskChangeRepository?.findByTask(userId, id)) ?? [])
  }

  // «Volver a mi versión»: restaura de una vez TODOS los campos con cambios locales a su último valor del
  // estudiante; los demás campos no se tocan. 409 si no es de Moodle o no hay nada que restaurar.
  async revertTask(id: string, userId: string = DEFAULT_ACCOUNT_ID): TaskResult<TaskResponse> {
    const existing = await this.findTask(id, userId)
    if (!existing.ok) return existing
    const task = existing.value
    if (task.source !== 'moodle') return err(new ConflictError('Solo las tareas importadas de Moodle tienen «Mis cambios».'))

    const changes = (await this.taskChangeRepository?.findByTask(userId, id)) ?? []
    const plan = planRevert(changes, fieldValuesOf(task))
    const updates: Partial<Task> = {}
    if ('title' in plan && plan.title) updates.title = plan.title
    if ('description' in plan) updates.description = plan.description ?? ''
    if ('dueDate' in plan) updates.dueDate = plan.dueDate ?? null
    if ('dueTime' in plan) updates.dueTime = plan.dueTime ?? null
    if ('subjectId' in plan) {
      // La materia pudo borrarse desde entonces: ese campo no se restaura.
      const target = plan.subjectId ?? null
      if (target === null || (await this.subjectRepository.findById(userId, target))) updates.subjectId = target
    }
    // Una hora sin día no existe (CHECK de la BD): si la fecha queda vacía, la hora también.
    const finalDate = updates.dueDate !== undefined ? updates.dueDate : task.dueDate
    if (finalDate === null && (updates.dueTime ?? task.dueTime) !== null) updates.dueTime = null
    if (Object.keys(updates).length === 0) {
      return err(new ConflictError('No hay cambios locales que restaurar.'))
    }

    const updated = await this.taskRepository.update(userId, id, updates)
    if (!updated) return err(new NotFoundError('No se encontró la tarea.'))
    return ok(await this.withLocalChange(userId, updated))
  }

  // Mueve TODAS las tareas de una materia a otra. Es el paso que permite
  // borrar una materia con tareas (ver SubjectService.deleteSubject).
  async reassignSubject(dto: ReassignSubjectDTO, userId: string = DEFAULT_ACCOUNT_ID): TaskResult<{ moved: number }> {
    if (
      typeof dto !== 'object' ||
      dto === null ||
      typeof dto.fromSubjectId !== 'string' ||
      typeof dto.toSubjectId !== 'string'
    ) {
      return err(new ValidationError("Debes enviar 'fromSubjectId' y 'toSubjectId' como texto."))
    }
    const { fromSubjectId, toSubjectId } = dto

    if (fromSubjectId === toSubjectId) {
      return err(new ValidationError('La materia de destino debe ser distinta de la de origen.'))
    }

    // Origen inexistente en esta cuenta → 404 (el recurso sobre el que actúas no existe).
    if (!(await this.subjectRepository.findById(userId, fromSubjectId))) {
      return err(new NotFoundError(`No existe la materia con id '${fromSubjectId}'.`))
    }
    // Destino inexistente en esta cuenta → 400 (un DATO del cuerpo es inválido), igual que al
    // crear una tarea con un subjectId que no existe.
    if (!(await this.subjectRepository.findById(userId, toSubjectId))) {
      return err(new ValidationError(`La materia de destino con id '${toSubjectId}' no existe.`))
    }

    const moved = await this.taskRepository.reassignSubject(userId, fromSubjectId, toSubjectId)
    return ok({ moved })
  }

  // Si la tarea vino de Moodle, se apunta su UID para que la sincronización no
  // la vuelva a crear. Orden: primero borrar y DESPUÉS apuntar; si fallara lo
  // segundo, lo peor es que la tarea se reimporte (se puede volver a borrar),
  // en vez de quedar una tarea viva que la sincronización ignora.
  async deleteTask(id: string, userId: string = DEFAULT_ACCOUNT_ID): TaskResult<void> {
    const task = await this.taskRepository.findById(userId, id)
    const deleted = task !== null && (await this.taskRepository.delete(userId, id))
    if (!deleted) {
      return err(new NotFoundError('No se encontró la tarea que quieres eliminar.'))
    }
    if (task.externalUid !== null) await this.taskRepository.dismissExternalUid(userId, task.externalUid)
    // Sus avisos de Revisión ya no tienen sentido (en PostgreSQL también caen en cascada).
    await this.reviewRepository?.removeForTask(userId, id)
    await this.taskChangeRepository?.removeForTask(userId, id)
    return ok(undefined)
  }
}
