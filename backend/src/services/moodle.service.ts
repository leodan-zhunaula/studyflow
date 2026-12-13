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
import { DEFAULT_ACCOUNT_ID } from '../config/env.js'
import type { ITaskRepository } from '../repositories/task.repository.js'
import type { SubjectService } from './subject.service.js'
import type { Subject, Task } from '../types/index.js'
import { AppError } from '../errors/AppError.js'
import { err, ok, type Result } from '../shared/result.js'
import { assertAllowedUrl, FeedError, isLocalHost, type FeedFailure } from './ics.downloader.js'
import { htmlToText, parseIcal, type IcalEvent } from './ical.parser.js'

// Función que descarga el texto del calendario. Se INYECTA: en producción es
// `fetchFeed` (descarga segura); en las pruebas es una función que devuelve un
// texto fijo (sin red).
export type FeedFetcher = (url: string) => Promise<string>

export interface SyncSummary {
  // Eventos leídos del calendario.
  processed: number
  created: number
  // Ya existían y Moodle trae algún cambio (título, descripción, fecha o materia).
  updated: number
  // Ya existían sin cambios (o UID repetido dentro del mismo calendario).
  skipped: number
  // Eventos de tareas que borraste a mano: no se vuelven a crear.
  dismissed: number
  // Tareas importadas que dejaron de venir en el calendario y pasaron al archivo.
  archived: number
  // Tareas archivadas que volvieron a aparecer y salieron del archivo.
  restored: number
  // De las tareas creadas, las que llegaron sin fecha o sin descripción.
  incomplete: number
  subjectsCreated: number
}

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
export interface MoodleStatus {
  configured: boolean
  mode: 'sample' | 'real' | null
  // Por qué la configuración no sirve (sin datos sensibles), o null si está bien.
  problem: string | null
}

// Materia por defecto si el evento no trae curso.
const FALLBACK_SUBJECT = 'Moodle'

// Mensajes para la persona según el motivo del fallo. Ninguno incluye la URL.
const FAILURE_MESSAGES: Record<FeedFailure, { status: number; message: string }> = {
  'invalid-url': { status: 503, message: 'La URL de Moodle configurada no es válida o no está permitida (debe ser https).' },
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
  ) {}

  isConfigured(): boolean {
    return this.icalUrl !== ''
  }

  status(): MoodleStatus {
    if (!this.isConfigured()) return { configured: false, mode: null, problem: null }
    try {
      const url = assertAllowedUrl(this.icalUrl, this.allowLocalHttp)
      const mode = isLocalHost(url) && url.pathname.endsWith('/moodle-sample.ics') ? 'sample' : 'real'
      return { configured: true, mode, problem: null }
    } catch {
      return { configured: true, mode: null, problem: FAILURE_MESSAGES['invalid-url'].message }
    }
  }

  async sync(userId: string = DEFAULT_ACCOUNT_ID): Promise<Result<SyncSummary, AppError>> {
    if (!this.isConfigured()) {
      return err(new AppError('Moodle no está configurado: define MOODLE_ICAL_URL en backend/.env.', 503))
    }
    const status = this.status()
    if (status.problem) return err(new AppError(status.problem, FAILURE_MESSAGES['invalid-url'].status))

    // 1. Descargar. Los mensajes son genéricos a propósito: el error original
    // podría contener la URL (y con ella el token).
    let text: string
    try {
      text = await this.fetcher(this.icalUrl)
    } catch (error) {
      const failure = error instanceof FeedError ? error : null
      const info = FAILURE_MESSAGES[failure?.reason ?? 'network']
      // Se registra SOLO el motivo (y el código HTTP), nunca el error original.
      console.error(`[moodle] descarga fallida: ${failure?.reason ?? 'unknown'}${failure?.httpStatus ? ` (HTTP ${failure.httpStatus})` : ''}`)
      return err(new AppError(info.message, info.status))
    }

    // 2. Interpretar.
    let events: IcalEvent[]
    try {
      events = parseIcal(text)
    } catch {
      console.error('[moodle] el contenido descargado no es un calendario válido')
      return err(new AppError('La respuesta de Moodle no es un calendario iCal válido. Revisa la URL.', 502))
    }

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
  return { title: event.summary || 'Actividad de Moodle', description, dueDate: event.dueDate, subjectId }
}
