// =============================================================================
// services/review.service.ts — Revisión v0.4 (lo que Moodle dejó por decidir)
// =============================================================================
// Una sincronización NO decide por el estudiante cuando hay dudas: crea un
// «elemento de Revisión» y espera. Este servicio:
//   - lista los abiertos (GET /api/review),
//   - aplica la decisión (POST /api/review/:id/resolve),
//   - cuenta los abiertos por subpestaña (contador del sidebar),
//   - borra los «ya no está en Moodle» vencidos si el estudiante lo pidió.
//
// Reglas (REQUISITOS.md § Reglas v0.4 · 5, API_CONTRACT.md § 2.6 y § 3.6):
//   missing   → keep (queda sin vínculo, guarda el UID) | discard (borra + lápida)
//   duplicate → keepBoth | keepOne { keepTaskId }
//   changed   → acceptMoodle | keepMine
//   returned  → relink | keepSeparate
// Los duplicados, los cambios y las materias NUNCA se borran solos.
// -----------------------------------------------------------------------------

import { DEFAULT_ACCOUNT_ID } from '../config/env.js'
import { parseWith } from '../schemas/common.js'
import { reviewResolveSchema } from '../schemas/moodle.schema.js'
import type { ICourseRepository } from '../repositories/course.repository.js'
import type { IReviewRepository, StoredReviewItem } from '../repositories/review.repository.js'
import type { ISettingsRepository } from '../repositories/settings.repository.js'
import type { ISubjectRepository } from '../repositories/subject.repository.js'
import type { ITaskRepository } from '../repositories/task.repository.js'
import type { ITaskChangeRepository } from '../repositories/taskChange.repository.js'
import type {
  MoodleReviewCounts,
  ReviewItem,
  ReviewResolution,
  ReviewType,
  Settings,
  Task,
  TaskResponse,
} from '../types/index.js'
import { VALID_REVIEW_TYPES } from '../types/index.js'
import { AppError, ConflictError, NotFoundError, ValidationError } from '../errors/AppError.js'
import { err, ok, type Result } from '../shared/result.js'
import { MOODLE_FIELD_NAMES, type MoodleFields } from './review.rules.js'
import { buildOverrideRows, fieldValuesOf, MAX_VERSIONS_PER_TASK } from './taskChange.rules.js'

type ReviewResult<T> = Promise<Result<T, AppError>>

const DAY_MS = 24 * 60 * 60 * 1000

// Acciones permitidas por tipo (la tabla de API_CONTRACT § 2.6).
const ACTIONS: Record<ReviewType, string[]> = {
  missing: ['keep', 'discard'],
  duplicate: ['keepBoth', 'keepOne'],
  changed: ['acceptMoodle', 'keepMine'],
  subject: ['rename', 'merge', 'keepSeparate'],
  returned: ['relink', 'keepSeparate'],
}

export interface ReviewCounts {
  total: number
  byType: MoodleReviewCounts
}

export class ReviewService {
  constructor(
    private reviewRepository: IReviewRepository,
    private taskRepository: ITaskRepository,
    private subjectRepository: ISubjectRepository,
    private settingsRepository: ISettingsRepository,
    // Reloj INYECTADO: las pruebas fijan «ahora» para comprobar el borrado automático.
    private now: () => Date = () => new Date(),
    // Regla de curso que deja «Fusionar» para las próximas sincronizaciones.
    private courseRepository?: ICourseRepository,
    // Hito 5: cuando aceptas la versión de Moodle se guarda la tuya en «Mis cambios».
    private taskChangeRepository?: ITaskChangeRepository,
  ) {}

  // De lo guardado a lo que sale por la API: sin `moodleFields`, `resolvedAt`
  // ni `resolution`, y con los campos calculados.
  private async toPublic(item: StoredReviewItem, settings: Settings, userId: string): Promise<ReviewItem> {
    // «4 tareas importadas» (pantalla 25): solo en los avisos de materia.
    const importedTaskCount =
      item.type === 'subject' && item.subjectId !== null
        ? (await this.taskRepository.findAll(userId, { subjectId: item.subjectId })).length
        : null
    return {
      id: item.id,
      type: item.type,
      taskId: item.taskId,
      otherTaskId: item.otherTaskId,
      subjectId: item.subjectId,
      similarSubjectId: item.similarSubjectId,
      courseCode: item.courseCode,
      importedTaskCount,
      similarity: item.similarity,
      changes: item.changes,
      createdAt: item.createdAt,
      keptAt: item.keptAt,
      autoDeleteAt: this.autoDeleteAt(item, settings),
    }
  }

  // Solo los «ya no está» (y solo con el modo «borrar a los N días»).
  private autoDeleteAt(item: StoredReviewItem, settings: Settings): string | null {
    if (item.type !== 'missing') return null
    if (settings.missingTaskMode !== 'autoDelete' || settings.autoDeleteDays === null) return null
    return new Date(new Date(item.createdAt).getTime() + settings.autoDeleteDays * DAY_MS).toISOString()
  }

  // Borra los «ya no está en Moodle» cuyo plazo venció. Se llama al sincronizar
  // y al leer la Revisión: el borrado depende del TIEMPO, no de quién pregunte,
  // y es idempotente. Devuelve cuántos borró. Guarda la lápida, así que no
  // vuelven a importarse.
  async purgeExpired(userId: string = DEFAULT_ACCOUNT_ID): Promise<number> {
    const settings = await this.settingsRepository.getByUserId(userId)
    if (settings.missingTaskMode !== 'autoDelete' || settings.autoDeleteDays === null) return 0
    const now = this.now().getTime()
    let purged = 0
    for (const item of await this.reviewRepository.findOpen(userId, 'missing')) {
      const due = this.autoDeleteAt(item, settings)
      if (due === null || new Date(due).getTime() > now || item.taskId === null) continue
      const claimed = await this.reviewRepository.resolve(userId, item.id, 'autoDeleted', this.now().toISOString())
      if (!claimed) continue // otra petición ya lo resolvió
      await this.deleteImportedTask(userId, item.taskId)
      purged++
    }
    return purged
  }

  async list(type: unknown, userId: string = DEFAULT_ACCOUNT_ID): ReviewResult<ReviewItem[]> {
    let filter: ReviewType | undefined
    if (type !== undefined) {
      if (typeof type !== 'string' || !VALID_REVIEW_TYPES.includes(type as ReviewType)) {
        return err(new ValidationError(`El tipo debe ser uno de: ${VALID_REVIEW_TYPES.join(', ')}.`, 'type'))
      }
      filter = type as ReviewType
    }
    await this.purgeExpired(userId)
    const settings = await this.settingsRepository.getByUserId(userId)
    const items = await this.reviewRepository.findOpen(userId, filter)
    return ok(await Promise.all(items.map((item) => this.toPublic(item, settings, userId))))
  }

  // Contadores del sidebar y de las subpestañas. «Volvió a Moodle» se muestra
  // dentro de «Ya no está en Moodle» (pantalla 39), así que cuenta ahí.
  async counts(userId: string = DEFAULT_ACCOUNT_ID): Promise<ReviewCounts> {
    const byType: MoodleReviewCounts = { missing: 0, duplicate: 0, changed: 0, subject: 0 }
    for (const item of await this.reviewRepository.findOpen(userId)) {
      byType[item.type === 'returned' ? 'missing' : item.type]++
    }
    return { total: byType.missing + byType.duplicate + byType.changed + byType.subject, byType }
  }

  async resolve(
    id: string,
    dto: unknown,
    userId: string = DEFAULT_ACCOUNT_ID,
  ): ReviewResult<{ resolved: ReviewItem; task: TaskResponse | null }> {
    const parsedBody = parseWith(reviewResolveSchema, dto, { withField: true })
    if (!parsedBody.ok) return parsedBody
    const body: Record<string, unknown> = parsedBody.value

    const item = await this.reviewRepository.findById(userId, id)
    if (!item) return err(new NotFoundError('No se encontró el elemento de revisión.'))
    if (item.resolvedAt !== null) return err(new ConflictError('Este elemento ya se resolvió.'))

    const action = body.action
    if (typeof action !== 'string' || !ACTIONS[item.type].includes(action)) {
      const allowed = ACTIONS[item.type].length > 0 ? ACTIONS[item.type].join(', ') : 'ninguna por ahora'
      return err(new ValidationError(`Acción no válida para «${item.type}». Acciones permitidas: ${allowed}.`, 'action'))
    }

    // 1) Validar (sin tocar nada), 2) reclamar el elemento, 3) ejecutar.
    // Reclamar ANTES de ejecutar es necesario: descartar borra la tarea y, en
    // PostgreSQL, su elemento cae en cascada. Si dos peticiones llegan a la vez,
    // solo una consigue reclamarlo; la otra recibe 409 y no ejecuta nada.
    const prepared = await this.prepare(userId, item, action as ReviewResolution, body)
    if (!prepared.ok) return prepared
    const settings = await this.settingsRepository.getByUserId(userId)
    const claimed = await this.reviewRepository.resolve(userId, id, action as ReviewResolution, this.now().toISOString())
    if (!claimed) return err(new ConflictError('Este elemento ya se resolvió.'))
    const task = await prepared.value()
    const withHistory = (await this.taskChangeRepository?.findTaskIdsWithChanges(userId)) ?? new Set<string>()
    return ok({
      resolved: await this.toPublic(claimed, settings, userId),
      task: task ? { ...task, hasLocalChanges: task.source === 'moodle' && withHistory.has(task.id) } : null,
    })
  }

  // Comprueba que la acción es posible y devuelve la función que la ejecuta
  // (que devuelve la tarea afectada, o null si se borró).
  private async prepare(
    userId: string,
    item: StoredReviewItem,
    action: ReviewResolution,
    body: Record<string, unknown>,
  ): ReviewResult<() => Promise<Task | null>> {
    if (item.type === 'subject') return this.prepareSubject(userId, item, action, body)
    const taskId = item.taskId
    if (taskId === null) return err(new AppError('El elemento no tiene una tarea asociada.', 409))
    const task = await this.taskRepository.findById(userId, taskId)
    if (!task) return err(new ConflictError('La tarea de este elemento ya no existe.'))

    switch (action) {
      case 'keep':
        // Conservar: tarea normal SIN vínculo con Moodle; guarda su UID original
        // (por eso no se borra `externalUid`) y cuándo la conservaste.
        return ok(() =>
          this.taskRepository.update(userId, taskId, { linkedToMoodle: false, confirmedAt: this.now().toISOString() }),
        )

      case 'discard':
        return ok(async () => {
          await this.deleteImportedTask(userId, taskId)
          return null
        })

      case 'keepBoth':
      case 'keepMine': // La copia de Moodle ya se actualizó al detectar el cambio: no se avisa hasta que Moodle cambie OTRA vez.
      case 'keepSeparate': // Queda como está; la decisión se recuerda para no avisar en cada sincronización.
        return ok(async () => task)

      case 'keepOne': {
        const keepTaskId = body.keepTaskId
        const candidates = [item.taskId, item.otherTaskId]
        if (typeof keepTaskId !== 'string' || !candidates.includes(keepTaskId)) {
          return err(new ValidationError('keepTaskId debe ser una de las dos tareas del duplicado.', 'keepTaskId'))
        }
        const dropId = keepTaskId === item.taskId ? item.otherTaskId : item.taskId
        if (dropId === null) return err(new AppError('El duplicado no tiene la otra tarea.', 409))
        const kept = await this.taskRepository.findById(userId, keepTaskId)
        if (!kept) return err(new ConflictError('La tarea que quieres conservar ya no existe.'))
        // Si la que se borra es de Moodle, su UID queda como lápida para que no vuelva.
        return ok(async () => {
          await this.deleteImportedTask(userId, dropId)
          return kept
        })
      }

      case 'acceptMoodle': {
        const updates = await this.moodleChangesToUpdates(userId, item)
        return ok(async () => {
          const updated = await this.taskRepository.update(userId, taskId, { ...updates, moodleUpdatedAt: this.now().toISOString() })
          // «Moodle actualizó X; se aplicó su versión y se guardó la tuya»: queda en «Mis cambios».
          if (updated && this.taskChangeRepository) {
            const rows = buildOverrideRows(fieldValuesOf(task), fieldValuesOf(updated))
            await this.taskChangeRepository.addVersion(userId, taskId, 'moodleOverride', rows, this.now().toISOString(), MAX_VERSIONS_PER_TASK)
          }
          return updated
        })
      }

      case 'relink': {
        // «Vincular con Moodle»: la tarea vuelve a ser la de Moodle, con sus datos.
        const fields = item.moodleFields
        const updates: Partial<Task> = { linkedToMoodle: true, moodleUpdatedAt: this.now().toISOString() }
        let snapshot: MoodleFields | null = null
        if (fields) {
          const subjectId =
            fields.subjectId !== null && (await this.subjectRepository.findById(userId, fields.subjectId))
              ? fields.subjectId
              : null
          Object.assign(updates, {
            title: fields.title,
            description: fields.description,
            dueDate: fields.dueDate,
            dueTime: fields.dueDate === null ? null : fields.dueTime,
            subjectId,
            externalUrl: fields.externalUrl,
          })
          snapshot = {
            title: fields.title,
            description: fields.description,
            dueDate: fields.dueDate,
            dueTime: fields.dueTime,
            subjectId,
          }
        }
        return ok(async () => {
          if (snapshot) await this.taskRepository.setMoodleSnapshot(userId, taskId, snapshot)
          return this.taskRepository.update(userId, taskId, updates)
        })
      }

      default:
        return err(new ValidationError('Acción no válida.', 'action'))
    }
  }

  // Acciones de «Materias» (pantalla 25): poner nombre, fusionar o mantener separadas.
  private async prepareSubject(
    userId: string,
    item: StoredReviewItem,
    action: ReviewResolution,
    body: Record<string, unknown>,
  ): ReviewResult<() => Promise<Task | null>> {
    const subjectId = item.subjectId
    if (subjectId === null) return err(new ConflictError('La materia de este elemento ya no existe.'))
    const subject = await this.subjectRepository.findById(userId, subjectId)
    if (!subject) return err(new ConflictError('La materia de este elemento ya no existe.'))

    switch (action) {
      case 'keepSeparate':
        return ok(async () => null)

      case 'rename': {
        const name = typeof body.name === 'string' ? body.name.trim() : ''
        if (!name) return err(new ValidationError('El nombre de la materia es obligatorio.', 'name'))
        const taken = (await this.subjectRepository.findAll(userId)).some(
          (s) => s.id !== subjectId && s.name.toLowerCase() === name.toLowerCase(),
        )
        if (taken) return err(new ConflictError(`Ya existe una materia llamada «${name}».`))
        return ok(async () => {
          await this.subjectRepository.update(userId, subjectId, { name })
          return null
        })
      }

      case 'merge': {
        const into = body.intoSubjectId
        if (typeof into !== 'string' || into === '') {
          return err(new ValidationError('Indica la materia destino con intoSubjectId.', 'intoSubjectId'))
        }
        if (into === subjectId) return err(new ValidationError('No se puede fusionar una materia consigo misma.', 'intoSubjectId'))
        if (!(await this.subjectRepository.findById(userId, into))) {
          return err(new ValidationError(`La materia destino con id '${into}' no existe.`, 'intoSubjectId'))
        }
        return ok(async () => {
          await this.taskRepository.reassignSubject(userId, subjectId, into)
          // Las próximas sincronizaciones mandan este curso a la materia destino.
          if (item.courseCode) {
            await this.courseRepository?.upsert(userId, { code: item.courseCode, subjectId: into, policy: 'assign' })
          }
          await this.subjectRepository.delete(userId, subjectId)
          return null
        })
      }

      default:
        return err(new ValidationError('Acción no válida.', 'action'))
    }
  }

  // Los `after` de un «cambió en Moodle» convertidos en cambios de la tarea.
  private async moodleChangesToUpdates(userId: string, item: StoredReviewItem): Promise<Partial<Task>> {
    const updates: Partial<Task> = {}
    for (const change of item.changes ?? []) {
      if (!MOODLE_FIELD_NAMES.includes(change.field)) continue
      if (change.field === 'title') updates.title = change.after ?? ''
      if (change.field === 'description') updates.description = change.after ?? ''
      if (change.field === 'dueDate') updates.dueDate = change.after
      if (change.field === 'dueTime') updates.dueTime = change.after
      if (change.field === 'subjectId') {
        // La materia pudo borrarse entre el aviso y la decisión: sin materia es lo seguro.
        const exists = change.after !== null && (await this.subjectRepository.findById(userId, change.after))
        updates.subjectId = exists ? change.after : null
      }
    }
    // Una hora sin día no se permite (CHECK de la BD).
    if (updates.dueDate === null) updates.dueTime = null
    return updates
  }

  // Borra la tarea y, si venía de Moodle, apunta su UID (lápida).
  private async deleteImportedTask(userId: string, taskId: string): Promise<void> {
    const task = await this.taskRepository.findById(userId, taskId)
    if (!task) return
    await this.taskRepository.delete(userId, taskId)
    if (task.externalUid !== null) await this.taskRepository.dismissExternalUid(userId, task.externalUid)
    await this.reviewRepository.removeForTask(userId, taskId)
    await this.taskChangeRepository?.removeForTask(userId, taskId)
  }
}
