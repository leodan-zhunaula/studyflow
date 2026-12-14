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
import { VALID_PRIORITIES } from '../types/index.js'
import type {
  ArchivedTask,
  CreateTaskDTO,
  Priority,
  ReassignSubjectDTO,
  Task,
  TaskFilters,
  UpdateTaskDTO,
} from '../types/index.js'
import { type AppError, ConflictError, NotFoundError, ValidationError } from '../errors/AppError.js'
import { err, ok, type Result } from '../shared/result.js'

// Atajo para no repetir el tipo de error en cada firma.
type TaskResult<T> = Promise<Result<T, AppError>>

// Cuánto dura la revisión de una tarea archivada antes de quedar "lista para
// borrar". No se borra sola: solo cambia cómo la muestra la app.
export const ARCHIVE_REVIEW_MS = 2 * 24 * 60 * 60 * 1000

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
function validateFieldTypes(dto: unknown): Result<void, ValidationError> {
  if (typeof dto !== 'object' || dto === null || Array.isArray(dto)) {
    return err(new ValidationError('El cuerpo de la solicitud debe ser un objeto JSON.'))
  }
  const body = dto as Record<string, unknown>

  for (const field of ['title', 'description']) {
    if (body[field] !== undefined && typeof body[field] !== 'string') {
      return err(new ValidationError(`El campo '${field}' debe ser texto.`))
    }
  }

  // subjectId: texto (id de una materia) o null («Sin materia»).
  if (body.subjectId !== undefined && body.subjectId !== null && typeof body.subjectId !== 'string') {
    return err(new ValidationError("El campo 'subjectId' debe ser texto o null (sin materia)."))
  }

  if (body.priority !== undefined && !VALID_PRIORITIES.includes(body.priority as Priority)) {
    return err(new ValidationError(`Prioridad inválida. Debe ser una de: ${VALID_PRIORITIES.join(', ')}`))
  }

  if (body.completed !== undefined && typeof body.completed !== 'boolean') {
    return err(new ValidationError("El campo 'completed' debe ser true o false."))
  }

  // dueDate admite null o '' (sin fecha límite) o una fecha real 'AAAA-MM-DD'
  if (body.dueDate !== undefined && body.dueDate !== null && body.dueDate !== '') {
    if (!isValidDate(body.dueDate)) {
      return err(new ValidationError("El campo 'dueDate' debe ser una fecha válida con formato AAAA-MM-DD."))
    }
  }

  // dueTime admite null o '' (sin hora) o una hora real 'HH:MM'
  if (body.dueTime !== undefined && body.dueTime !== null && body.dueTime !== '') {
    if (typeof body.dueTime !== 'string' || !TIME_FORMAT.test(body.dueTime)) {
      return err(new ValidationError("El campo 'dueTime' debe ser una hora válida con formato HH:MM (00:00 a 23:59)."))
    }
  }

  return ok(undefined)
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

function isValidDate(value: unknown): boolean {
  if (typeof value !== 'string' || !DATE_FORMAT.test(value)) return false
  // '2026-02-31' cumple el formato pero no existe: JavaScript la "corregiría"
  // a otro día. Si al convertirla de vuelta no es la misma fecha, es inválida.
  const date = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value)
}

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
  ) {}

  // Listar no tiene errores esperados: siempre ok (si la BD se cae, eso es un
  // error INESPERADO y sigue lanzándose hasta el errorHandler).
  // Las archivadas NO salen aquí: así lista, Kanban, calendario y métricas
  // (que usan esta lista) las ocultan sin tocar el frontend.
  async getAllTasks(filters?: TaskFilters, userId: string = DEFAULT_ACCOUNT_ID): TaskResult<Task[]> {
    const tasks = await this.taskRepository.findAll(userId, { ...filters, archived: false })
    // Las que «ya no están en Moodle» esperan en Revisión y no salen en la lista
    // (REQUISITOS v0.4 · 5) hasta que el estudiante decida.
    const hidden = (await this.reviewRepository?.findOpenTaskIds(userId, 'missing')) ?? new Set<string>()
    return ok(hidden.size === 0 ? tasks : tasks.filter((task) => !hidden.has(task.id)))
  }

  // Tareas archivadas con su plazo de revisión calculado.
  async getArchivedTasks(userId: string = DEFAULT_ACCOUNT_ID): TaskResult<ArchivedTask[]> {
    const archived = await this.taskRepository.findAll(userId, { archived: true })
    const now = this.now().getTime()
    return ok(
      archived.map((task) => {
        const archivedAt = task.archivedAt as string // el filtro garantiza que no es null
        const deletableAt = new Date(new Date(archivedAt).getTime() + ARCHIVE_REVIEW_MS)
        return { ...task, archivedAt, deletableAt: deletableAt.toISOString(), readyToDelete: now >= deletableAt.getTime() }
      }),
    )
  }

  // "Confirmar": la tarea sale del archivo y vuelve a tus tareas. confirmedAt
  // hace que la sincronización ya no la archive aunque falte en el calendario.
  async confirmTask(id: string, userId: string = DEFAULT_ACCOUNT_ID): TaskResult<Task> {
    const existing = await this.getTaskById(id, userId)
    if (!existing.ok) return existing
    if (existing.value.archivedAt === null) {
      return err(new ConflictError('La tarea no está archivada: no hay nada que confirmar.'))
    }
    const updated = await this.taskRepository.update(userId, id, {
      archivedAt: null,
      confirmedAt: this.now().toISOString(),
    })
    if (!updated) {
      return err(new NotFoundError(`No se encontró la tarea con id: '${id}'`))
    }
    return ok(updated)
  }

  async getTaskById(id: string, userId: string = DEFAULT_ACCOUNT_ID): TaskResult<Task> {
    const task = await this.taskRepository.findById(userId, id)
    if (!task) {
      return err(new NotFoundError(`No se encontró la tarea con id: '${id}'`))
    }
    return ok(task)
  }

  async createTask(dto: CreateTaskDTO, userId: string = DEFAULT_ACCOUNT_ID): TaskResult<Task> {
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

    // 3. Prioridad por defecto (su validez ya la comprobó validateFieldTypes)
    const priority = dto.priority ?? 'medium'

    // 4. Construimos la entidad completa
    const now = new Date().toISOString()
    const newTask: Task = {
      id: randomUUID(),
      title: trimmedTitle,
      description: dto.description?.trim() ?? '',
      subjectId,
      priority,
      dueDate,
      dueTime,
      completed: false,
      // Lo que crea el usuario a mano es siempre 'manual' (sin UID externo).
      source: 'manual',
      externalUid: null,
      archivedAt: null,
      confirmedAt: null,
      linkedToMoodle: false,
      moodleUpdatedAt: null,
      externalUrl: null,
      createdAt: now,
      updatedAt: now,
    }

    return ok(await this.taskRepository.create(userId, newTask))
  }

  async updateTask(id: string, dto: UpdateTaskDTO, userId: string = DEFAULT_ACCOUNT_ID): TaskResult<Task> {
    const valid = validateFieldTypes(dto)
    if (!valid.ok) return valid

    // Verificamos que la tarea exista en esta cuenta antes de intentar modificarla
    const existing = await this.getTaskById(id, userId)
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
      updates.description = dto.description.trim()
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

    if (dto.completed !== undefined) {
      updates.completed = dto.completed
    }

    const updated = await this.taskRepository.update(userId, id, updates)
    if (!updated) {
      return err(new NotFoundError(`Error al actualizar la tarea con id: '${id}'`))
    }

    return ok(updated)
  }

  async toggleTaskCompleted(id: string, userId: string = DEFAULT_ACCOUNT_ID): TaskResult<Task> {
    const existing = await this.getTaskById(id, userId)
    if (!existing.ok) return existing

    const updated = await this.taskRepository.update(userId, id, {
      completed: !existing.value.completed,
    })
    // Antes era `updated!` (afirmar "no es null" sin comprobarlo). Si la tarea
    // se borra justo entre las dos operaciones, ahora devolvemos un 404 claro.
    if (!updated) {
      return err(new NotFoundError(`No se encontró la tarea con id: '${id}'`))
    }
    return ok(updated)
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
      return err(new NotFoundError(`No se encontró la tarea con id: '${id}' para eliminar`))
    }
    if (task.externalUid !== null) await this.taskRepository.dismissExternalUid(userId, task.externalUid)
    // Sus avisos de Revisión ya no tienen sentido (en PostgreSQL también caen en cascada).
    await this.reviewRepository?.removeForTask(userId, id)
    return ok(undefined)
  }
}
