// =============================================================================
// services/moodle.service.ts — Sincronización con el calendario de Moodle
// =============================================================================
// Flujo de `sync()` v0.4 (se ejecuta al pulsar el botón; la sincronización al
// abrir la app la dispara el frontend con el mismo endpoint):
//   1. Descargar el .ics (ics.downloader.ts; la URL lleva el token personal).
//   2. Convertirlo en eventos (ical.parser.ts).
//   3. Por cada evento, según su UID:
//      - la borraste a mano (UID en dismissed_external_uids) -> se ignora.
//      - ya existe y está VINCULADA a Moodle:
//          · Moodle no cambió nada desde la última copia -> no se toca.
//          · Moodle cambió y tú no la habías editado ni completado -> se aplica.
//          · Moodle cambió y SÍ la habías editado o completada -> NO se pisa:
//            va a Revisión como «Cambió en Moodle» (una completada sigue
//            completada).
//      - ya existe pero la CONSERVASTE (sin vínculo) -> «Volvió a Moodle».
//      - es nueva:
//          · misma huella exacta (título normalizado + materia + fecha) que otra
//            tarea -> se descarta sola, sin avisar (duplicatesDiscarded).
//          · parecida ≥ 80 % a otra -> se crea y va a Revisión como «Posible
//            duplicado».
//          · si no, se crea con source='moodle'.
//   4. Una tarea importada y vinculada que ya no viene en el calendario (y cuya
//      fecha cae DENTRO de la ventana que cubre el calendario) pasa a Revisión
//      como «Ya no está en Moodle» y deja de salir en la lista. Nunca se borra
//      sola salvo que el estudiante lo pida (modo «borrar a los N días»).
//
// ¿POR QUÉ LA VENTANA? El .ics de Moodle solo trae un rango de fechas (p. ej.
// los próximos 60 días). Una tarea de hace 3 meses no viene porque queda FUERA
// del rango, no porque se haya eliminado; avisar sería un falso positivo.
//
// IDEMPOTENCIA: ejecutar `sync()` dos veces seguidas con el mismo calendario
// da el mismo resultado que ejecutarla una; la segunda vez no crea, no
// actualiza ni levanta elementos nuevos (no repite avisos abiertos ni resueltos).
//
// SEGURIDAD: la URL contiene el token, así que NUNCA se incluye en mensajes de
// error, respuestas ni logs (solo el motivo del fallo).
// -----------------------------------------------------------------------------

import { randomUUID } from 'node:crypto'
import { parseWith } from '../schemas/common.js'
import { moodleConnectionSchema } from '../schemas/moodle.schema.js'
import { DEFAULT_ACCOUNT_ID, ENV } from '../config/env.js'
import {
  InMemoryMoodleConnectionRepository,
  type IMoodleConnectionRepository,
} from '../repositories/moodleConnection.repository.js'
import { InMemoryCourseRepository, type ICourseRepository } from '../repositories/course.repository.js'
import { InMemoryReviewRepository, type IReviewRepository } from '../repositories/review.repository.js'
import type { ITaskRepository } from '../repositories/task.repository.js'
import type { SubjectService } from './subject.service.js'
import type { ReviewService } from './review.service.js'
import type { ISettingsRepository } from '../repositories/settings.repository.js'
import { DEFAULT_TIMEZONE, resolveDue } from './moodle.time.js'
import type { MoodleConnection, Subject, SyncSummary, Task } from '../types/index.js'
import { AppError, ConflictError, ValidationError } from '../errors/AppError.js'
import { err, ok, type Result } from '../shared/result.js'
import { decryptSecret, EncryptionError, encryptSecret, parseEncryptionKey } from './crypto.service.js'
import { assertAllowedUrl, FeedError, isLocalHost, isMoodleCalendarUrl, type FeedFailure } from './ics.downloader.js'
import { htmlToText, parseIcal, type IcalEvent } from './ical.parser.js'
import { TITLE_MAX_LENGTH } from './task.service.js'
import {
  DUPLICATE_THRESHOLD,
  diffMoodleFields,
  fingerprint,
  sameMoodleFields,
  similarity,
  type MoodleFields,
} from './review.rules.js'

// Función que descarga el texto del calendario. Se INYECTA: en producción es
// `fetchFeed` (descarga segura); en las pruebas es una función que devuelve un
// texto fijo (sin red).
export type FeedFetcher = (url: string) => Promise<string>

export type { SyncSummary } from '../types/index.js'

// Rango de días ('AAAA-MM-DD', ambos incluidos) que cubre un calendario.
export interface FeedWindow {
  from: string
  to: string
}

// Primera y última fecha de los eventos del calendario, o null si ninguno
// tiene fecha (calendario vacío o solo eventos sin fecha): sin ventana no se
// puede saber qué "falta", así que no se archiva nada. Las fechas
// 'AAAA-MM-DD' se ordenan bien como texto, sin convertirlas a Date.
export function feedWindow(events: IcalEvent[]): FeedWindow | null {
  const dates = events.map((e) => e.dueDate).filter((d): d is string => d !== null)
  if (dates.length === 0) return null
  dates.sort()
  return { from: dates[0], to: dates[dates.length - 1] }
}

// Regla de «Ya no está en Moodle», como función PURA para probarla caso a caso.
// Se levanta un elemento si TODO esto se cumple:
//   - es de Moodle y sigue VINCULADA (las manuales y las conservadas no cuentan),
//   - su UID no viene en el calendario,
//   - no está ya pendiente de revisión ni en el archivo antiguo (v0.2),
//   - tiene fecha y esa fecha está dentro de la ventana del calendario.
export function shouldFlagMissing(
  task: Task,
  uidsInFeed: Set<string>,
  window: FeedWindow | null,
  alreadyPending: boolean,
): boolean {
  if (task.source !== 'moodle' || task.externalUid === null || !task.linkedToMoodle) return false
  if (uidsInFeed.has(task.externalUid) || alreadyPending) return false
  if (task.archivedAt !== null) return false
  if (window === null || task.dueDate === null) return false
  return task.dueDate >= window.from && task.dueDate <= window.to
}

// Los campos de una tarea que mandan Moodle y el estudiante a la vez.
function pickMoodleFields(task: Task): MoodleFields {
  return {
    title: task.title,
    description: task.description,
    dueDate: task.dueDate,
    dueTime: task.dueTime,
    subjectId: task.subjectId,
  }
}

// 'sample' = feed falso local de pruebas; 'real' = un calendario de verdad.
export interface MoodleStatus extends MoodleConnection {
  mode: 'sample' | 'real' | null
  // Por qué la configuración no sirve (sin datos sensibles), o null si está bien.
  problem: string | null
}

function extractDomain(rawUrl: string): string | null {
  try {
    return new URL(rawUrl).hostname || null
  } catch {
    return null
  }
}

const INVALID_CONNECTION_HELP =
  'La URL de Moodle no es válida. En Moodle ve a Calendario > Exportar calendario > Obtener URL del calendario (debe empezar por https://).'

// Mensaje ÚNICO para cualquier fallo al verificar una URL NUEVA (guardar o
// probar). ¿Por qué no decir el motivo? Si el servidor contestara distinto a
// «no conecta», «tardó», «no es un calendario» o «redirige», alguien podría
// usar el campo como sonda para descubrir qué hay en una red (CP-004). Los
// motivos detallados solo se dan para la URL YA GUARDADA, que pasó este filtro.
const UNVERIFIED_URL_MESSAGE =
  'No se pudo validar un calendario .ics en esa URL. Verifica que copiaste la URL completa desde Moodle > Calendario > Exportar calendario.'

// Valida una URL que escribe la persona (guardar o probar): reglas de red
// (https, sin IP ni nombres internos) y forma de URL de calendario de Moodle.
// El calendario de ejemplo de desarrollo (http://localhost) queda exento.
function checkNewMoodleUrl(rawUrl: string, allowLocalHttp: boolean): URL | null {
  try {
    const url = assertAllowedUrl(rawUrl, allowLocalHttp)
    if (url.protocol === 'http:') return url // solo llega aquí el ejemplo local fuera de producción
    return isMoodleCalendarUrl(url) ? url : null
  } catch {
    return null
  }
}

// Materia por defecto si el evento no trae curso.
const FALLBACK_SUBJECT = 'Moodle'

// Mensajes para la persona según el motivo del fallo. Ninguno incluye la URL.
const FAILURE_MESSAGES: Record<FeedFailure, { status: number; message: string }> = {
  'invalid-url': { status: 503, message: 'La URL de Moodle configurada no es válida o no está permitida (debe ser https).' },
  blocked: { status: 503, message: 'La URL de Moodle configurada no es válida o no está permitida (debe ser https).' },
  timeout: { status: 504, message: 'Moodle tardó demasiado en responder. Inténtalo de nuevo en unos minutos.' },
  network: { status: 502, message: 'No se pudo conectar con Moodle. Revisa tu conexión.' },
  'http-status': { status: 502, message: 'Moodle respondió con un error. Si persiste, revisa que el token no haya caducado.' },
  redirect: { status: 502, message: 'Moodle intentó redirigir a otro sitio; por seguridad no se sigue.' },
  'too-large': { status: 502, message: 'El calendario de Moodle es demasiado grande para importarlo.' },
  'content-type': { status: 502, message: 'Moodle no devolvió un archivo de calendario (.ics). Revisa la URL y el token.' },
}

// Convierte 'codigo=Nombre;codigo2=Nombre 2' (variable MOODLE_COURSE_NAMES) en
// un mapa. Los códigos se comparan sin distinguir mayúsculas. Se ignoran los
// pares sin '=' o con nombre vacío. Los nombres no pueden contener ';' ni '='.
export function parseCourseNames(raw: string): Map<string, string> {
  const names = new Map<string, string>()
  for (const pair of raw.split(';')) {
    const eq = pair.indexOf('=')
    if (eq === -1) continue
    const code = pair.slice(0, eq).trim().toLowerCase()
    const name = pair.slice(eq + 1).trim()
    if (code && name) names.set(code, name)
  }
  return names
}

// ¿Parece un código de curso de Moodle («03110107_03110287_0311714») y no un
// nombre («Bases de Datos»)? Sin espacios, solo letras, números y _ . - , y con
// al menos un número. Si es un código, la materia nace «sin nombre» y se le
// pregunta al estudiante cómo llamarla.
export function looksLikeCourseCode(text: string): boolean {
  return /^[A-Za-z0-9._-]+$/.test(text) && /\d/.test(text)
}

export class MoodleSyncService {
  constructor(
    private icalUrl: string,
    private fetcher: FeedFetcher,
    private taskRepository: ITaskRepository,
    private subjectService: SubjectService,
    private courseNames: Map<string, string> = new Map(),
    // http://localhost solo se admite fuera de producción (feed de pruebas).
    private allowLocalHttp: boolean = process.env.NODE_ENV !== 'production',
    // Reloj INYECTADO: las pruebas pasan uno fijo para controlar archivedAt.
    private now: () => Date = () => new Date(),
    private moodleConnectionRepository: IMoodleConnectionRepository = new InMemoryMoodleConnectionRepository(),
    private encryptionKey: string = ENV.MOODLE_ENCRYPTION_KEY,
    // Revisión v0.4: dónde se guardan los avisos y quién los cuenta y borra.
    private reviewRepository: IReviewRepository = new InMemoryReviewRepository(),
    private reviewService?: ReviewService,
    private courseRepository: ICourseRepository = new InMemoryCourseRepository(),
    // Para leer la zona horaria del estudiante (CP-007). Sin él se usa la de por defecto.
    private settingsRepository?: ISettingsRepository,
  ) {}

  isConfigured(): boolean {
    return this.icalUrl !== ''
  }

  private async resolveUrl(userId: string): Promise<Result<string, AppError>> {
    const record = await this.moodleConnectionRepository.findByUserId(userId)
    if (record?.encryptedUrl) {
      try {
        return ok(decryptSecret(record.encryptedUrl, this.encryptionKey))
      } catch (error) {
        const message = error instanceof EncryptionError ? error.message : 'Error al descifrar la conexión de Moodle.'
        return err(new AppError(message, 503))
      }
    }
    if (this.icalUrl) {
      return ok(this.icalUrl)
    }
    return err(new AppError('Moodle no está configurado: guarda tu URL de Moodle o define MOODLE_ICAL_URL.', 503))
  }

  async getConnection(userId: string = DEFAULT_ACCOUNT_ID): Promise<MoodleConnection> {
    const record = await this.moodleConnectionRepository.findByUserId(userId)
    const hasStoredUrl = Boolean(record?.encryptedUrl)
    const configured = hasStoredUrl || this.icalUrl !== ''
    const domain = hasStoredUrl ? record?.domain ?? null : this.icalUrl ? extractDomain(this.icalUrl) : null
    // El borrado automático depende del tiempo: se aplica también al leer el estado.
    await this.reviewService?.purgeExpired(userId)
    const counts = (await this.reviewService?.counts(userId)) ?? {
      total: 0,
      byType: { missing: 0, duplicate: 0, changed: 0, subject: 0 },
    }

    return {
      configured,
      domain,
      lastSyncAt: record?.lastSyncAt ?? null,
      lastSyncEvents: record?.lastSyncEvents ?? null,
      lastError: record?.lastError ?? null,
      lastSyncSummary: record?.lastSyncSummary ?? null,
      reviewCount: counts.total,
      reviewCounts: counts.byType,
    }
  }

  async status(userId: string = DEFAULT_ACCOUNT_ID): Promise<MoodleStatus> {
    const connection = await this.getConnection(userId)
    if (!connection.configured) {
      return { ...connection, mode: null, problem: null }
    }

    const record = await this.moodleConnectionRepository.findByUserId(userId)
    if (record?.encryptedUrl) {
      return { ...connection, mode: 'real', problem: null }
    }

    try {
      const url = assertAllowedUrl(this.icalUrl, this.allowLocalHttp)
      const mode = isLocalHost(url) && url.pathname.endsWith('/moodle-sample.ics') ? 'sample' : 'real'
      return { ...connection, mode, problem: null }
    } catch {
      return { ...connection, mode: null, problem: FAILURE_MESSAGES['invalid-url'].message }
    }
  }

  private async downloadAndParse(rawUrl: string): Promise<Result<IcalEvent[], AppError>> {
    try {
      assertAllowedUrl(rawUrl, this.allowLocalHttp)
    } catch {
      return err(new AppError(FAILURE_MESSAGES['invalid-url'].message, FAILURE_MESSAGES['invalid-url'].status))
    }

    let text: string
    try {
      text = await this.fetcher(rawUrl)
    } catch (error) {
      const failure = error instanceof FeedError ? error : null
      const info = FAILURE_MESSAGES[failure?.reason ?? 'network']
      // Se registra SOLO el motivo (y el código HTTP), nunca la URL ni el token.
      console.error(
        `[moodle] descarga fallida: ${failure?.reason ?? 'unknown'}${failure?.httpStatus ? ` (HTTP ${failure.httpStatus})` : ''}`,
      )
      return err(new AppError(info.message, info.status))
    }

    try {
      return ok(parseIcal(text))
    } catch {
      console.error('[moodle] el contenido descargado no es un calendario válido')
      return err(new AppError('La respuesta de Moodle no es un calendario iCal válido. Revisa la URL.', 502))
    }
  }

  async setConnection(dto: unknown, userId: string = DEFAULT_ACCOUNT_ID): Promise<Result<MoodleConnection, AppError>> {
    if (typeof dto !== 'object' || dto === null || Array.isArray(dto)) {
      return err(new ValidationError('El cuerpo de la solicitud debe ser un objeto JSON.'))
    }
    const shape = parseWith(moodleConnectionSchema, dto, { withField: true })
    if (!shape.ok) return shape
    const rawUrl = shape.value.url
    if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
      return err(new ValidationError(INVALID_CONNECTION_HELP, 'url'))
    }
    const trimmedUrl = rawUrl.trim()

    const parsedUrl = checkNewMoodleUrl(trimmedUrl, this.allowLocalHttp)
    if (!parsedUrl) {
      return err(new ValidationError(INVALID_CONNECTION_HELP, 'url'))
    }

    try {
      parseEncryptionKey(this.encryptionKey)
    } catch (error) {
      const message = error instanceof EncryptionError ? error.message : 'Falta configurar la clave de cifrado.'
      return err(new AppError(message, 503))
    }

    // Probamos la URL ANTES de guardarla: si falla, se conserva la anterior.
    const verified = await this.downloadAndParse(trimmedUrl)
    if (!verified.ok) {
      return err(new ValidationError(UNVERIFIED_URL_MESSAGE, 'url'))
    }

    const encrypted = encryptSecret(trimmedUrl, this.encryptionKey)
    const domain = parsedUrl.hostname
    await this.moodleConnectionRepository.saveConnection(userId, encrypted, domain)
    return ok(await this.getConnection(userId))
  }

  async testConnection(
    dto: unknown,
    userId: string = DEFAULT_ACCOUNT_ID,
  ): Promise<Result<{ ok: true; events: number }, AppError>> {
    let targetUrl: string | undefined
    if (dto !== undefined && dto !== null && typeof dto === 'object' && !Array.isArray(dto)) {
      const rawUrl = (dto as Record<string, unknown>).url
      if (rawUrl !== undefined) {
        if (typeof rawUrl !== 'string' || !rawUrl.trim() || !checkNewMoodleUrl(rawUrl.trim(), this.allowLocalHttp)) {
          return err(new ValidationError(INVALID_CONNECTION_HELP, 'url'))
        }
        targetUrl = rawUrl.trim()
      }
    } else if (dto !== undefined) {
      return err(new ValidationError('El cuerpo de la solicitud debe ser un objeto JSON.'))
    }

    const isNewUrl = targetUrl !== undefined
    if (!targetUrl) {
      const resolved = await this.resolveUrl(userId)
      if (!resolved.ok) return resolved
      targetUrl = resolved.value
    }

    const events = await this.downloadAndParse(targetUrl)
    if (!events.ok) {
      // URL nueva: mensaje único, sin pistas del motivo (ver UNVERIFIED_URL_MESSAGE).
      if (isNewUrl) return err(new ValidationError(UNVERIFIED_URL_MESSAGE, 'url'))
      return events
    }
    return ok({ ok: true, events: events.value.length })
  }

  async deleteConnection(userId: string = DEFAULT_ACCOUNT_ID): Promise<Result<void, AppError>> {
    await this.moodleConnectionRepository.deleteConnection(userId)
    return ok(undefined)
  }

  // Cuentas que están sincronizando ahora mismo. Sin esto, dos sincronizaciones
  // simultáneas (doble clic, «al abrir la app» + botón) leerían el mismo estado y
  // crearían las mismas tareas y avisos dos veces. La segunda recibe 409.
  // Solo protege UNA instancia del servidor; con varias (AWS) habrá que mover el
  // candado a la base de datos (ver docs/tecnica/AUDITORIA_DEVELOP.md, O-10).
  private syncing = new Set<string>()

  async sync(userId: string = DEFAULT_ACCOUNT_ID): Promise<Result<SyncSummary, AppError>> {
    if (this.syncing.has(userId)) {
      return err(new ConflictError('Ya hay una sincronización en curso. Espera unos segundos e inténtalo de nuevo.'))
    }
    this.syncing.add(userId)
    try {
      return await this.runSync(userId)
    } finally {
      this.syncing.delete(userId)
    }
  }

  private async runSync(userId: string): Promise<Result<SyncSummary, AppError>> {
    const resolved = await this.resolveUrl(userId)
    if (!resolved.ok) return resolved

    const parsed = await this.downloadAndParse(resolved.value)
    if (!parsed.ok) {
      await this.moodleConnectionRepository.recordSyncError(userId, {
        message: parsed.error.message,
        at: this.now().toISOString(),
      })
      return parsed
    }
    const events = parsed.value
    const nowIso = this.now().toISOString()
    // Zona horaria del estudiante: la hora que manda Moodle (UTC) se lee en ELLA (CP-007).
    const timeZone = (await this.settingsRepository?.getByUserId(userId))?.timezone ?? DEFAULT_TIMEZONE

    // Lo que ya conocemos: tareas importadas por UID, la última copia de lo que
    // mandó Moodle de cada una, las lápidas, las que esperan en Revisión como
    // «ya no está» (ocultas de la lista) y todas las visibles (para duplicados).
    const imported = await this.taskRepository.findAll(userId, { source: 'moodle' })
    const byUid = new Map(imported.map((t) => [t.externalUid as string, t]))
    const snapshots = await this.taskRepository.findMoodleSnapshots(userId)
    const dismissedUids = await this.taskRepository.findDismissedUids(userId)
    const pendingMissing = await this.reviewRepository.findOpenTaskIds(userId, 'missing')

    // Candidatos a duplicado: tareas visibles de cualquier origen. Se indexan por
    // huella exacta y se van AÑADIENDO las que se crean en esta misma pasada.
    const candidates = (await this.taskRepository.findAll(userId)).filter(
      (t) => t.archivedAt === null && !pendingMissing.has(t.id),
    )
    const byFingerprint = new Map<string, Task>(candidates.map((t) => [fingerprint(t), t]))

    // Materias existentes, indexadas por nombre en minúsculas (el nombre es
    // único sin distinguir mayúsculas, igual que en SubjectService).
    const subjectsResult = await this.subjectService.getAllSubjects(userId)
    if (!subjectsResult.ok) return subjectsResult
    const subjectsByName = new Map<string, Subject>(subjectsResult.value.map((s) => [s.name.toLowerCase(), s]))
    // Materias que ya vinieron de Moodle, por código de curso, y las reglas por curso (D-07).
    const subjectsByCode = new Map<string, Subject>(
      subjectsResult.value.filter((s) => s.moodleCourseCode).map((s) => [(s.moodleCourseCode as string).toLowerCase(), s]),
    )
    const subjectsById = new Map<string, Subject>(subjectsResult.value.map((s) => [s.id, s]))
    const courseRules = new Map((await this.courseRepository.findAll(userId)).map((r) => [r.code.toLowerCase(), r]))

    const summary: SyncSummary = {
      processed: events.length,
      created: 0,
      updated: 0,
      skipped: 0,
      dismissed: 0,
      archived: 0, // v0.2: siempre 0 (ver SyncSummary)
      restored: 0, // v0.2: siempre 0
      incomplete: 0,
      subjectsCreated: 0,
      review: { missing: 0, duplicate: 0, changed: 0, subject: 0, returned: 0 },
      duplicatesDiscarded: 0,
    }
    // UIDs ya tratados en esta sincronización (por si el feed repite alguno).
    const seen = new Set<string>()

    const register = (subject: Subject) => {
      subjectsByName.set(subject.name.toLowerCase(), subject)
      subjectsById.set(subject.id, subject)
      if (subject.moodleCourseCode) subjectsByCode.set(subject.moodleCourseCode.toLowerCase(), subject)
    }

    // Materia del evento. Orden de decisión (D-07):
    //   1. Regla del curso con `assign` → esa materia (o «Sin materia» si es null).
    //   2. La materia que ya vino de ese código de curso.
    //   3. El nombre (MOODLE_COURSE_NAMES del .env, o el propio código) → si existe
    //      una materia con ese nombre se ADOPTA (queda ligada al código).
    //   4. Si no existe y `create`, se crea y, si el nombre es solo un código o se
    //      parece a otra materia, se levanta un aviso «Materias» (pantalla 25).
    // Con `create` false solo mira: no crea ni adopta nada.
    const subjectFor = async (event: IcalEvent, create: boolean): Promise<Result<Subject | null, AppError>> => {
      const code = event.categories[0]
      if (!code) {
        const fallback = subjectsByName.get(FALLBACK_SUBJECT.toLowerCase())
        if (fallback || !create) return ok(fallback ?? null)
        const created = await this.subjectService.createSubject({ name: FALLBACK_SUBJECT }, userId)
        if (!created.ok) return created
        register(created.value)
        summary.subjectsCreated++
        return ok(created.value)
      }

      const rule = courseRules.get(code.toLowerCase())
      if (rule && rule.policy === 'assign') {
        return ok(rule.subjectId ? (subjectsById.get(rule.subjectId) ?? null) : null)
      }

      const byCode = subjectsByCode.get(code.toLowerCase())
      if (byCode) return ok(byCode)

      const name = this.courseNames.get(code.toLowerCase()) ?? code
      const byName = subjectsByName.get(name.toLowerCase())
      if (byName) {
        if (create && byName.moodleCourseCode === null) {
          const adopted = await this.subjectService.setMoodleCourseCode(byName.id, code, userId)
          if (!adopted.ok) return adopted
          register(adopted.value)
          return ok(adopted.value)
        }
        return ok(byName)
      }
      if (!create) return ok(null)

      const created = await this.subjectService.createSubject({ name }, userId, code)
      if (!created.ok) return created
      summary.subjectsCreated++

      // ¿Hay que preguntarle al estudiante? Sí si el nombre es solo el código (no
      // tiene nombre propio) o si se parece a una materia que ya tiene.
      const unnamed = name === code && looksLikeCourseCode(code)
      let similar: { subject: Subject; score: number } | null = null
      if (!unnamed) {
        for (const other of subjectsById.values()) {
          const score = similarity({ title: name, description: '' }, { title: other.name, description: '' })
          if (score >= DUPLICATE_THRESHOLD && (similar === null || score > similar.score)) similar = { subject: other, score }
        }
      }
      register(created.value)
      if (unnamed || similar) {
        await this.reviewRepository.create(userId, {
          type: 'subject',
          subjectId: created.value.id,
          courseCode: code,
          similarSubjectId: similar?.subject.id ?? null,
          similarity: similar?.score ?? null,
          createdAt: nowIso,
        })
        summary.review.subject++
      }
      return ok(created.value)
    }

    for (const event of events) {
      if (seen.has(event.uid)) {
        summary.skipped++
        continue
      }
      seen.add(event.uid)

      const existing = byUid.get(event.uid)
      if (!existing && dismissedUids.has(event.uid)) {
        summary.dismissed++
        continue
      }

      // --- Tarea que CONSERVASTE (sin vínculo): su evento volvió a Moodle -------
      if (existing && !existing.linkedToMoodle) {
        const subject = await subjectFor(event, false)
        if (!subject.ok) return subject
        const fields = { ...toMoodleFields(event, subject.value?.id ?? null, timeZone), externalUrl: eventLink(event) }
        const ignored = await this.reviewRepository.hasResolved(userId, 'returned', existing.id, 'keepSeparate')
        const open = await this.reviewRepository.findOpenFor(userId, 'returned', { taskId: existing.id })
        if (open) {
          await this.reviewRepository.patch(userId, open.id, { moodleFields: fields })
        } else if (!ignored) {
          await this.reviewRepository.create(userId, {
            type: 'returned',
            taskId: existing.id,
            keptAt: existing.confirmedAt,
            moodleFields: fields,
            createdAt: nowIso,
          })
          summary.review.returned++
        }
        summary.skipped++
        continue
      }

      // --- Tarea que ya conocemos y sigue vinculada ----------------------------
      if (existing) {
        const subject = await subjectFor(event, true)
        if (!subject.ok) return subject
        const fields = toMoodleFields(event, subject.value?.id ?? null, timeZone)
        const link = eventLink(event)

        // Reapareció en el calendario mientras esperaba como «ya no está»: ya no hace falta decidir.
        if (pendingMissing.has(existing.id)) {
          const open = await this.reviewRepository.findOpenFor(userId, 'missing', { taskId: existing.id })
          if (open) await this.reviewRepository.resolve(userId, open.id, 'reappeared', nowIso)
          pendingMissing.delete(existing.id)
        }
        // Reapareció tras archivarse con el modelo v0.2: sale del archivo.
        const wasArchived = existing.archivedAt !== null

        const current = pickMoodleFields(existing)
        // Sin copia (importada antes de la v0.4): se asume que el estudiante no la tocó.
        const snapshot = snapshots.get(existing.id) ?? current
        const moodleChanged = !sameMoodleFields(snapshot, fields)

        if (!moodleChanged) {
          if (!snapshots.has(existing.id)) await this.taskRepository.setMoodleSnapshot(userId, existing.id, fields)
          if (wasArchived) await this.taskRepository.update(userId, existing.id, { archivedAt: null })
          summary.skipped++
          continue
        }

        // ¿La tocaste tú? Editada (difiere de la última copia de Moodle) o completada.
        // Tareas importadas ANTES de la v0.4 no tienen copia: no se puede saber qué editaste.
        // Para no pisar tu trabajo, si la tarea se modificó alguna vez (updatedAt posterior a
        // createdAt) se trata como tocada: Moodle avisa en vez de sobrescribir. Si nunca se
        // modificó, se actualiza en silencio. Peor caso: un aviso de más (nunca un dato perdido).
        const legacyModified = !snapshots.has(existing.id) && existing.updatedAt !== existing.createdAt
        const touchedByStudent = existing.completed || legacyModified || !sameMoodleFields(snapshot, current)
        await this.taskRepository.setMoodleSnapshot(userId, existing.id, fields)

        if (!touchedByStudent) {
          // Moodle manda: se aplica tal cual.
          await this.taskRepository.update(userId, existing.id, {
            ...fields,
            externalUrl: link,
            moodleUpdatedAt: nowIso,
            ...(wasArchived ? { archivedAt: null } : {}),
          })
          summary.updated++
          continue
        }

        // La tocaste: NO se pisa nada. Se avisa de lo que Moodle quiere cambiar
        // respecto a TU versión actual. Una completada sigue completada.
        if (wasArchived) await this.taskRepository.update(userId, existing.id, { archivedAt: null })
        // CP-007: si Moodle empieza a mandar la HORA de una tarea que siempre vino sin hora
        // (mismo día), se completa en silencio: no es un cambio que merezca un aviso, y
        // sin esta regla la primera sincronización tras activar la hora llenaría la
        // Revisión de avisos. Si tú pusiste o quitaste la hora, se respeta tu decisión.
        let mine = current
        if (snapshot.dueTime === null && current.dueTime === null && fields.dueTime !== null && current.dueDate === fields.dueDate) {
          await this.taskRepository.update(userId, existing.id, { dueTime: fields.dueTime, moodleUpdatedAt: nowIso })
          mine = { ...current, dueTime: fields.dueTime }
        }
        // El aviso lista SOLO lo que Moodle cambió desde su última copia (y que difiere de
        // tu versión). Si editaste el título y Moodle solo movió la fecha, no se menciona el
        // título: «Aceptar lo de Moodle» no debe revertir algo que Moodle no tocó.
        const changedByMoodle = new Set(diffMoodleFields(snapshot, fields).map((c) => c.field))
        const changes = diffMoodleFields(mine, fields).filter((c) => changedByMoodle.has(c.field))
        if (changes.length === 0) {
          summary.skipped++ // Moodle llegó a lo mismo que ya tienes
          continue
        }
        const moodleFields = { ...fields, externalUrl: link }
        const open = await this.reviewRepository.findOpenFor(userId, 'changed', { taskId: existing.id })
        if (open) {
          // Moodle volvió a cambiar la misma tarea: se actualiza el aviso abierto.
          await this.reviewRepository.patch(userId, open.id, { changes, moodleFields })
        } else {
          await this.reviewRepository.create(userId, {
            type: 'changed',
            taskId: existing.id,
            changes,
            moodleFields,
            createdAt: nowIso,
          })
          summary.review.changed++
        }
        summary.skipped++
        continue
      }

      // --- Evento nuevo --------------------------------------------------------
      const subjectLookup = await subjectFor(event, false)
      if (!subjectLookup.ok) return subjectLookup
      const known = toMoodleFields(event, subjectLookup.value?.id ?? null, timeZone)

      // Huella exacta: si la materia aún no existe, ninguna tarea puede compartirla.
      if (subjectLookup.value) {
        if (byFingerprint.has(fingerprint(known))) {
          summary.duplicatesDiscarded++
          continue
        }
      }
      // Similitud ≥ 80 %: la mejor candidata. Dos tareas de Moodle con distinta
      // fecha son entregas distintas (p. ej. un cuestionario semanal).
      let best: { task: Task; score: number } | null = null
      for (const candidate of candidates) {
        if (candidate.externalUid !== null && candidate.dueDate !== known.dueDate) continue
        const score = similarity(known, candidate)
        if (score >= DUPLICATE_THRESHOLD && (best === null || score > best.score)) best = { task: candidate, score }
      }

      const subject = await subjectFor(event, true)
      if (!subject.ok) return subject
      const fields = toMoodleFields(event, subject.value?.id ?? null, timeZone)

      const task: Task = {
        id: randomUUID(),
        ...fields,
        priority: 'medium',
        completed: false,
        source: 'moodle',
        externalUid: event.uid,
        archivedAt: null,
        confirmedAt: null,
        linkedToMoodle: true,
        moodleUpdatedAt: nowIso,
        externalUrl: eventLink(event),
        createdAt: nowIso,
        updatedAt: nowIso,
      }
      await this.taskRepository.create(userId, task, fields)
      summary.created++
      if (!task.dueDate || !task.description) summary.incomplete++
      candidates.push(task)
      byFingerprint.set(fingerprint(task), task)

      if (best) {
        await this.reviewRepository.create(userId, {
          type: 'duplicate',
          taskId: task.id,
          otherTaskId: best.task.id,
          similarity: best.score,
          createdAt: nowIso,
        })
        summary.review.duplicate++
      }
    }

    // 4. «Ya no está en Moodle». Llegamos aquí solo si la descarga y el parseo
    // salieron bien; si el calendario viene vacío, `feedWindow` es null y no se
    // levanta nada.
    const window = feedWindow(events)
    for (const task of imported) {
      if (!shouldFlagMissing(task, seen, window, pendingMissing.has(task.id))) continue
      await this.reviewRepository.create(userId, { type: 'missing', taskId: task.id, createdAt: nowIso })
      summary.review.missing++
    }

    // 5. Borrado automático de las que llevan N días sin revisarse (si se pidió).
    await this.reviewService?.purgeExpired(userId)

    await this.moodleConnectionRepository.recordSyncSuccess(userId, nowIso, summary.processed, summary)

    return ok(summary)
  }
}

// Título, descripción, fecha y materia tal como los manda Moodle. Si el evento
// trae un enlace propio que la descripción no menciona, se añade al final
// (el enlace también va aparte en Task.externalUrl).
// Fecha y hora (CP-007): se leen en la zona horaria del estudiante; un evento de
// día completo no trae hora y vence al final del día.
function toMoodleFields(event: IcalEvent, subjectId: string | null, timeZone: string): MoodleFields {
  let description = htmlToText(event.description)
  if (event.url && !description.includes(event.url)) {
    description = description ? `${description}\n\nEnlace: ${event.url}` : `Enlace: ${event.url}`
  }
  const { dueDate, dueTime } = resolveDue(event.due, timeZone)
  return { title: toTaskTitle(event.summary), description, dueDate, dueTime, subjectId }
}

// Enlace «Abrir en Moodle»: la propiedad URL del evento o, si no viene, el
// primer enlace de la descripción. null si no hay ninguno.
function eventLink(event: IcalEvent): string | null {
  if (event.url) return event.url
  const match = htmlToText(event.description).match(/https?:\/\/[^\s<>")]+/)
  return match ? match[0] : null
}

// Moodle no limita el título; StudyFlow sí (TITLE_MAX_LENGTH). Si viene más
// largo se recorta con «…»: así la tarea importada se puede editar después sin
// que el formulario rechace un título que la persona no escribió. El texto
// completo no se pierde del todo: suele repetirse en la descripción.
export function toTaskTitle(summary: string): string {
  const title = summary || 'Actividad de Moodle'
  return title.length > TITLE_MAX_LENGTH ? `${title.slice(0, TITLE_MAX_LENGTH - 1).trimEnd()}…` : title
}
