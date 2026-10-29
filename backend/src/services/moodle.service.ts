// =============================================================================
// services/moodle.service.ts — Sincronización con el calendario de Moodle
// =============================================================================
// Flujo de `sync()`:
//   1. Descargar el .ics (ics.downloader.ts; la URL lleva el token personal).
//   2. Convertirlo en eventos (ical.parser.ts).
//   3. Descartar los eventos cuyo UID ya está registrado  <- evita duplicados.
//   4. Por cada evento nuevo: buscar (o crear) la materia del curso y crear la
//      tarea con source='moodle' y externalUid=UID.
//
// IDEMPOTENCIA: ejecutar `sync()` dos veces seguidas da el mismo resultado que
// ejecutarla una; la segunda vez `created` es 0. Se garantiza por partida
// doble: este filtro por UID y el UNIQUE de `tasks.external_uid` en la BD.
//
// SOLO INSERTA: nunca actualiza ni borra tareas. Así lo que el usuario edite a
// mano (título, fecha, materia...) no se pisa, y una tarea que deje de aparecer
// en Moodle tampoco se elimina. Por eso `LAST-MODIFIED` se lee pero no se usa
// para actualizar.
//
// SEGURIDAD: la URL contiene el token, así que NUNCA se incluye en mensajes de
// error, respuestas ni logs (solo el motivo del fallo).
// -----------------------------------------------------------------------------

import { randomUUID } from 'node:crypto'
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
  // Ya estaban registrados (mismo UID): no se tocan.
  skipped: number
  // De las tareas creadas, las que llegaron sin fecha o sin descripción.
  incomplete: number
  subjectsCreated: number
}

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

  async sync(): Promise<Result<SyncSummary, AppError>> {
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

    // 3. Eventos nuevos = los que no tienen su UID registrado.
    const knownUids = await this.taskRepository.findExternalUids()

    // Materias existentes, indexadas por nombre en minúsculas (el nombre es
    // único sin distinguir mayúsculas, igual que en SubjectService).
    const subjectsResult = await this.subjectService.getAllSubjects()
    if (!subjectsResult.ok) return subjectsResult
    const subjectsByName = new Map<string, Subject>(subjectsResult.value.map((s) => [s.name.toLowerCase(), s]))

    const summary: SyncSummary = { processed: events.length, created: 0, skipped: 0, incomplete: 0, subjectsCreated: 0 }

    for (const event of events) {
      if (knownUids.has(event.uid)) {
        summary.skipped++
        continue
      }

      // 4a. Materia: el código de curso se traduce con MOODLE_COURSE_NAMES; si no
      // está en el mapa se usa tal cual (se puede renombrar luego desde la app).
      const code = event.categories[0]
      const subjectName = code ? (this.courseNames.get(code.toLowerCase()) ?? code) : FALLBACK_SUBJECT
      let subject = subjectsByName.get(subjectName.toLowerCase())
      if (!subject) {
        const created = await this.subjectService.createSubject({ name: subjectName })
        if (!created.ok) return created
        subject = created.value
        subjectsByName.set(subjectName.toLowerCase(), subject)
        summary.subjectsCreated++
      }

      // 4b. Tarea. Si el evento trae un enlace propio que la descripción no
      // menciona, se añade al final (Task no tiene campo para el enlace).
      let description = htmlToText(event.description)
      if (event.url && !description.includes(event.url)) {
        description = description ? `${description}\n\nEnlace: ${event.url}` : `Enlace: ${event.url}`
      }

      const now = new Date().toISOString()
      const task: Task = {
        id: randomUUID(),
        title: event.summary || 'Actividad de Moodle',
        description,
        subjectId: subject.id,
        priority: 'medium',
        dueDate: event.dueDate,
        completed: false,
        source: 'moodle',
        externalUid: event.uid,
        createdAt: now,
        updatedAt: now,
      }
      await this.taskRepository.create(task)
      knownUids.add(event.uid) // por si el mismo UID viniera repetido en el feed
      summary.created++
      if (!task.dueDate || !task.description) summary.incomplete++
    }

    return ok(summary)
  }
}
