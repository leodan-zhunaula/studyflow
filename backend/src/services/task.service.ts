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
import type { ITaskRepository } from '../repositories/task.repository.js'
import type { ISubjectRepository } from '../repositories/subject.repository.js'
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

  for (const field of ['title', 'description', 'subjectId']) {
    if (body[field] !== undefined && typeof body[field] !== 'string') {
      return err(new ValidationError(`El campo '${field}' debe ser texto.`))
    }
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

  return ok(undefined)
}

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
  ) {}

  // Listar no tiene errores esperados: siempre ok (si la BD se cae, eso es un
  // error INESPERADO y sigue lanzándose hasta el errorHandler).
  // Las archivadas NO salen aquí: así lista, Kanban, calendario y métricas
  // (que usan esta lista) las ocultan sin tocar el frontend.
  async getAllTasks(filters?: TaskFilters): TaskResult<Task[]> {
    return ok(await this.taskRepository.findAll({ ...filters, archived: false }))
  }

  // Tareas archivadas con su plazo de revisión calculado.
  async getArchivedTasks(): TaskResult<ArchivedTask[]> {
    const archived = await this.taskRepository.findAll({ archived: true })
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
  async confirmTask(id: string): TaskResult<Task> {
    const existing = await this.getTaskById(id)
    if (!existing.ok) return existing
    if (existing.value.archivedAt === null) {
      return err(new ConflictError('La tarea no está archivada: no hay nada que confirmar.'))
    }
    const updated = await this.taskRepository.update(id, { archivedAt: null, confirmedAt: this.now().toISOString() })
    if (!updated) {
      return err(new NotFoundError(`No se encontró la tarea con id: '${id}'`))
    }
    return ok(updated)
  }

  async getTaskById(id: string): TaskResult<Task> {
    const task = await this.taskRepository.findById(id)
    if (!task) {
      return err(new NotFoundError(`No se encontró la tarea con id: '${id}'`))
    }
    return ok(task)
  }

  async createTask(dto: CreateTaskDTO): TaskResult<Task> {
    // Si la validación falló, devolvemos ESE MISMO resultado de error hacia
    // arriba. Es el equivalente explícito de lo que antes hacía `throw` solo.
    const valid = validateFieldTypes(dto)
    if (!valid.ok) return valid

    // 1. Regla de negocio: El título es obligatorio y no puede ser solo espacios
    const trimmedTitle = dto.title?.trim()
    if (!trimmedTitle) {
      return err(new ValidationError('El título de la tarea es obligatorio y no puede estar vacío.'))
    }

    // 2. Regla de negocio: La materia asignada debe existir
    if (!dto.subjectId) {
      return err(new ValidationError('Debes especificar un subjectId para la tarea.'))
    }
    const subject = await this.subjectRepository.findById(dto.subjectId)
    if (!subject) {
      return err(new ValidationError(`La materia con id '${dto.subjectId}' no existe.`))
    }

    // 3. Prioridad por defecto (su validez ya la comprobó validateFieldTypes)
    const priority = dto.priority ?? 'medium'

    // 4. Construimos la entidad completa
    const now = new Date().toISOString()
    const newTask: Task = {
      id: randomUUID(),
      title: trimmedTitle,
      description: dto.description?.trim() ?? '',
      subjectId: dto.subjectId,
      priority,
      dueDate: dto.dueDate || null,
      completed: false,
      // Lo que crea el usuario a mano es siempre 'manual' (sin UID externo).
      source: 'manual',
      externalUid: null,
      archivedAt: null,
      confirmedAt: null,
      createdAt: now,
      updatedAt: now,
    }

    return ok(await this.taskRepository.create(newTask))
  }

  async updateTask(id: string, dto: UpdateTaskDTO): TaskResult<Task> {
    const valid = validateFieldTypes(dto)
    if (!valid.ok) return valid

    // Verificamos que la tarea exista antes de intentar modificarla
    const existing = await this.getTaskById(id)
    if (!existing.ok) return existing

    const updates: Partial<Task> = {}

    // Validar título si viene en la solicitud
    if (dto.title !== undefined) {
      const trimmed = dto.title.trim()
      if (!trimmed) {
        return err(new ValidationError('El título no puede quedar vacío.'))
      }
      updates.title = trimmed
    }

    if (dto.description !== undefined) {
      updates.description = dto.description.trim()
    }

    // Validar materia si viene en la solicitud
    if (dto.subjectId !== undefined) {
      const subject = await this.subjectRepository.findById(dto.subjectId)
      if (!subject) {
        return err(new ValidationError(`La materia con id '${dto.subjectId}' no existe.`))
      }
      updates.subjectId = dto.subjectId
    }

    if (dto.priority !== undefined) {
      updates.priority = dto.priority
    }

    if (dto.dueDate !== undefined) {
      updates.dueDate = dto.dueDate || null
    }

    if (dto.completed !== undefined) {
      updates.completed = dto.completed
    }

    const updated = await this.taskRepository.update(id, updates)
    if (!updated) {
      return err(new NotFoundError(`Error al actualizar la tarea con id: '${id}'`))
    }

    return ok(updated)
  }

  async toggleTaskCompleted(id: string): TaskResult<Task> {
    const existing = await this.getTaskById(id)
    if (!existing.ok) return existing

    const updated = await this.taskRepository.update(id, {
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
  async reassignSubject(dto: ReassignSubjectDTO): TaskResult<{ moved: number }> {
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

    // Origen inexistente → 404 (el recurso sobre el que actúas no existe).
    if (!(await this.subjectRepository.findById(fromSubjectId))) {
      return err(new NotFoundError(`No existe la materia con id '${fromSubjectId}'.`))
    }
    // Destino inexistente → 400 (un DATO del cuerpo es inválido), igual que al
    // crear una tarea con un subjectId que no existe.
    if (!(await this.subjectRepository.findById(toSubjectId))) {
      return err(new ValidationError(`La materia de destino con id '${toSubjectId}' no existe.`))
    }

    const moved = await this.taskRepository.reassignSubject(fromSubjectId, toSubjectId)
    return ok({ moved })
  }

  // Si la tarea vino de Moodle, se apunta su UID para que la sincronización no
  // la vuelva a crear. Orden: primero borrar y DESPUÉS apuntar; si fallara lo
  // segundo, lo peor es que la tarea se reimporte (se puede volver a borrar),
  // en vez de quedar una tarea viva que la sincronización ignora.
  async deleteTask(id: string): TaskResult<void> {
    const task = await this.taskRepository.findById(id)
    const deleted = task !== null && (await this.taskRepository.delete(id))
    if (!deleted) {
      return err(new NotFoundError(`No se encontró la tarea con id: '${id}' para eliminar`))
    }
    if (task.externalUid !== null) await this.taskRepository.dismissExternalUid(task.externalUid)
    return ok(undefined)
  }
}
