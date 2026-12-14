// =============================================================================
// services/moodle.service.ts — Sincronización con el calendario de Moodle
// =============================================================================
// Flujo de `sync()` (solo se ejecuta al pulsar el botón; no hay sincronización
// automática):
//   1. Descargar el .ics (ics.downloader.ts; la URL lleva el token personal).
//   2. Convertirlo en eventos (ical.parser.ts).
//   3. Por cada evento, según su UID:
//      - ya existe una tarea con ese UID  -> se ACTUALIZA con los datos de
//        Moodle (título, descripción, fecha, materia) si algo cambió. Prioridad
//        y "completada" son del usuario y no se tocan. Si estaba archivada,
//        sale del archivo. Así nunca se recrea una tarea completada ni una
//        archivada: ya existen.
//      - el usuario la BORRÓ a mano (UID en dismissed_external_uids) -> se ignora.
//      - es nueva -> se crea con source='moodle' y externalUid=UID.
//   4. ARCHIVO: una tarea importada que ya no viene en el calendario se archiva
//      (archivedAt = ahora) solo si su fecha cae DENTRO de la ventana de fechas
//      que cubre el calendario descargado (ver `feedWindow`). Las manuales y las
//      confirmadas nunca se archivan. Nunca se borra nada automáticamente.
//
// ¿POR QUÉ LA VENTANA? El .ics de Moodle solo trae un rango de fechas (p. ej.
// los próximos 60 días). Una tarea de hace 3 meses no viene porque queda FUERA
// del rango, no porque se haya eliminado; archivarla sería un falso positivo.
//
// IDEMPOTENCIA: ejecutar `sync()` dos veces seguidas con el mismo calendario
// da el mismo resultado que ejecutarla una; la segunda vez no crea, no
// actualiza ni archiva nada. La refuerza el UNIQUE de `tasks.external_uid`.
//
// SEGURIDAD: la URL contiene el token, así que NUNCA se incluye en mensajes de
// error, respuestas ni logs (solo el motivo del fallo).
// -----------------------------------------------------------------------------

import { randomUUID } from 'node:crypto'
import { DEFAULT_ACCOUNT_ID, ENV } from '../config/env.js'
import {
  InMemoryMoodleConnectionRepository,
  type IMoodleConnectionRepository,
} from '../repositories/moodleConnection.repository.js'
import type { ITaskRepository } from '../repositories/task.repository.js'
import type { SubjectService } from './subject.service.js'
import type { MoodleConnection, Subject, SyncSummary, Task } from '../types/index.js'
import { AppError, ValidationError } from '../errors/AppError.js'
import { err, ok, type Result } from '../shared/result.js'
import { decryptSecret, EncryptionError, encryptSecret, parseEncryptionKey } from './crypto.service.js'
import { assertAllowedUrl, FeedError, isLocalHost, isMoodleCalendarUrl, type FeedFailure } from './ics.downloader.js'
import { htmlToText, parseIcal, type IcalEvent } from './ical.parser.js'
import { TITLE_MAX_LENGTH } from './task.service.js'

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

// Regla de archivo, como función PURA para poder probarla caso a caso.
// Se archiva una tarea si TODO esto se cumple:
//   - es de Moodle (las manuales nunca se archivan),
//   - su UID no viene en el calendario,
//   - no está ya archivada ni la confirmaste,
//   - tiene fecha y esa fecha está dentro de la ventana del calendario.
export function shouldArchive(task: Task, uidsInFeed: Set<string>, window: FeedWindow | null): boolean {
  if (task.source !== 'moodle' || task.externalUid === null) return false
  if (uidsInFeed.has(task.externalUid)) return false
  if (task.archivedAt !== null || task.confirmedAt !== null) return false
  if (window === null || task.dueDate === null) return false
  return task.dueDate >= window.from && task.dueDate <= window.to
}

// Los campos que manda Moodle. Prioridad y completada NO están: son del usuario.
type MoodleFields = Pick<Task, 'title' | 'description' | 'dueDate' | 'subjectId'>
const MOODLE_FIELDS: (keyof MoodleFields)[] = ['title', 'description', 'dueDate', 'subjectId']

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

const EMPTY_REVIEW_COUNTS = { missing: 0, duplicate: 0, changed: 0, subject: 0 }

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

    return {
      configured,
      domain,
      lastSyncAt: record?.lastSyncAt ?? null,
      lastSyncEvents: record?.lastSyncEvents ?? null,
      lastError: record?.lastError ?? null,
      lastSyncSummary: record?.lastSyncSummary ?? null,
      reviewCount: 0,
      reviewCounts: { ...EMPTY_REVIEW_COUNTS },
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
    const rawUrl = (dto as Record<string, unknown>).url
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

  async sync(userId: string = DEFAULT_ACCOUNT_ID): Promise<Result<SyncSummary, AppError>> {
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

    // 3. Lo que ya conocemos: tareas importadas (también las archivadas) por
    // UID, y los UIDs de las que borraste a mano.
    const imported = await this.taskRepository.findAll(userId, { source: 'moodle' })
    const byUid = new Map(imported.map((t) => [t.externalUid as string, t]))
    const dismissedUids = await this.taskRepository.findDismissedUids(userId)

    // Materias existentes, indexadas por nombre en minúsculas (el nombre es
    // único sin distinguir mayúsculas, igual que en SubjectService).
    const subjectsResult = await this.subjectService.getAllSubjects(userId)
    if (!subjectsResult.ok) return subjectsResult
    const subjectsByName = new Map<string, Subject>(subjectsResult.value.map((s) => [s.name.toLowerCase(), s]))

    const summary: SyncSummary = {
      processed: events.length,
      created: 0,
      updated: 0,
      skipped: 0,
      dismissed: 0,
      archived: 0,
      restored: 0,
      incomplete: 0,
      subjectsCreated: 0,
    }
    // UIDs ya tratados en esta sincronización (por si el feed repite alguno).
    const seen = new Set<string>()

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

      // Materia: el código de curso se traduce con MOODLE_COURSE_NAMES; si no
      // está en el mapa se usa tal cual (se puede renombrar luego desde la app).
      const code = event.categories[0]
      const subjectName = code ? (this.courseNames.get(code.toLowerCase()) ?? code) : FALLBACK_SUBJECT
      let subject = subjectsByName.get(subjectName.toLowerCase())
      if (!subject) {
        const created = await this.subjectService.createSubject({ name: subjectName }, userId)
        if (!created.ok) return created
        subject = created.value
        subjectsByName.set(subjectName.toLowerCase(), subject)
        summary.subjectsCreated++
      }
      const fields = toMoodleFields(event, subject.id)

      if (existing) {
        // Solo los campos que cambiaron DE VERDAD: si no hay ninguno (y no
        // estaba archivada), no se llama a update y updatedAt no se mueve.
        const changed = MOODLE_FIELDS.filter((key) => existing[key] !== fields[key])
        const wasArchived = existing.archivedAt !== null
        if (changed.length === 0 && !wasArchived) {
          summary.skipped++
          continue
        }
        const changes: Partial<Task> = Object.fromEntries(changed.map((key) => [key, fields[key]]))
        if (wasArchived) changes.archivedAt = null // reapareció: sale del archivo
        await this.taskRepository.update(userId, existing.id, changes)
        if (changed.length > 0) summary.updated++
        if (wasArchived) summary.restored++
        continue
      }

      const now = this.now().toISOString()
      const task: Task = {
        id: randomUUID(),
        ...fields,
        // La hora de Moodle se importará con las reglas v0.4 de sincronización;
        // por ahora las importadas vencen al final del día.
        dueTime: null,
        priority: 'medium',
        completed: false,
        source: 'moodle',
        externalUid: event.uid,
        archivedAt: null,
        confirmedAt: null,
        createdAt: now,
        updatedAt: now,
      }
      await this.taskRepository.create(userId, task)
      summary.created++
      if (!task.dueDate || !task.description) summary.incomplete++
    }

    // 4. Archivo. Llegamos aquí solo si la descarga y el parseo salieron bien;
    // si el calendario viene vacío, `feedWindow` es null y no se archiva nada.
    const window = feedWindow(events)
    const archivedAt = this.now().toISOString()
    for (const task of imported) {
      if (!shouldArchive(task, seen, window)) continue
      await this.taskRepository.update(userId, task.id, { archivedAt })
      summary.archived++
    }

    await this.moodleConnectionRepository.recordSyncSuccess(
      userId,
      this.now().toISOString(),
      summary.processed,
      summary,
    )

    return ok(summary)
  }
}

// Título, descripción, fecha y materia tal como los manda Moodle. Si el evento
// trae un enlace propio que la descripción no menciona, se añade al final
// (Task no tiene campo para el enlace).
function toMoodleFields(event: IcalEvent, subjectId: string): MoodleFields {
  let description = htmlToText(event.description)
  if (event.url && !description.includes(event.url)) {
    description = description ? `${description}\n\nEnlace: ${event.url}` : `Enlace: ${event.url}`
  }
  return { title: toTaskTitle(event.summary), description, dueDate: event.dueDate, subjectId }
}

// Moodle no limita el título; StudyFlow sí (TITLE_MAX_LENGTH). Si viene más
// largo se recorta con «…»: así la tarea importada se puede editar después sin
// que el formulario rechace un título que la persona no escribió. El texto
// completo no se pierde del todo: suele repetirse en la descripción.
export function toTaskTitle(summary: string): string {
  const title = summary || 'Actividad de Moodle'
  return title.length > TITLE_MAX_LENGTH ? `${title.slice(0, TITLE_MAX_LENGTH - 1).trimEnd()}…` : title
}
