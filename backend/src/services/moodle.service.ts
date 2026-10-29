// =============================================================================
// services/moodle.service.ts — Sincronización con el calendario de Moodle
// =============================================================================
// Flujo de `sync()`:
//   1. Descargar el .ics (la URL lleva el token personal).
//   2. Convertirlo en eventos (ical.parser.ts).
//   3. Descartar los eventos cuyo UID ya está registrado  <- evita duplicados.
//   4. Por cada evento nuevo: buscar (o crear) la materia con el nombre del
//      curso y crear la tarea con source='moodle' y externalUid=UID.
//
// IDEMPOTENCIA: ejecutar `sync()` dos veces seguidas da el mismo resultado que
// ejecutarla una; la segunda vez `created` es 0. Se garantiza por partida
// doble: este filtro por UID y el UNIQUE de `tasks.external_uid` en la BD.
//
// SEGURIDAD: la URL contiene el token, así que NUNCA se incluye en mensajes de
// error, respuestas ni logs.
// -----------------------------------------------------------------------------

import { randomUUID } from 'node:crypto'
import type { ITaskRepository } from '../repositories/task.repository.js'
import type { SubjectService } from './subject.service.js'
import type { Subject, Task } from '../types/index.js'
import { AppError } from '../errors/AppError.js'
import { err, ok, type Result } from '../shared/result.js'
import { dueDateFromIcal, htmlToText, parseIcal } from './ical.parser.js'

// Función que descarga el texto del calendario. Se INYECTA: en producción es
// `fetch`; en las pruebas es una función que devuelve un texto fijo (sin red).
export type FeedFetcher = (url: string) => Promise<string>

export const fetchFeed: FeedFetcher = async (url) => {
  const response = await fetch(url, { signal: AbortSignal.timeout(15_000) })
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
  return response.text()
}

export interface SyncSummary {
  created: number
  skipped: number
  subjectsCreated: number
}

// Materia por defecto si el evento no trae curso.
const FALLBACK_SUBJECT = 'Moodle'

export class MoodleSyncService {
  constructor(
    private icalUrl: string,
    private fetcher: FeedFetcher,
    private taskRepository: ITaskRepository,
    private subjectService: SubjectService,
  ) {}

  isConfigured(): boolean {
    return this.icalUrl !== ''
  }

  async sync(): Promise<Result<SyncSummary, AppError>> {
    if (!this.isConfigured()) {
      return err(new AppError('Moodle no está configurado: define MOODLE_ICAL_URL en backend/.env.', 503))
    }

    // 1. Descargar. Mensajes genéricos a propósito: el error original podría
    // contener la URL (y con ella el token).
    let text: string
    try {
      text = await this.fetcher(this.icalUrl)
    } catch {
      return err(new AppError('No se pudo descargar el calendario de Moodle. Revisa la URL y tu conexión.', 502))
    }
    if (!text.includes('BEGIN:VCALENDAR')) {
      return err(new AppError('La respuesta de Moodle no es un calendario iCal válido. Revisa la URL.', 502))
    }

    // 2-3. Eventos nuevos = los que no tienen su UID registrado.
    const events = parseIcal(text)
    const knownUids = await this.taskRepository.findExternalUids()

    // Materias existentes, indexadas por nombre en minúsculas (el nombre es
    // único sin distinguir mayúsculas, igual que en SubjectService).
    const subjectsResult = await this.subjectService.getAllSubjects()
    if (!subjectsResult.ok) return subjectsResult
    const subjectsByName = new Map<string, Subject>(subjectsResult.value.map((s) => [s.name.toLowerCase(), s]))

    const summary: SyncSummary = { created: 0, skipped: 0, subjectsCreated: 0 }

    for (const event of events) {
      if (knownUids.has(event.uid)) {
        summary.skipped++
        continue
      }

      // 4a. Materia: la del curso, o la creamos.
      const subjectName = event.category ?? FALLBACK_SUBJECT
      let subject = subjectsByName.get(subjectName.toLowerCase())
      if (!subject) {
        const created = await this.subjectService.createSubject({ name: subjectName })
        if (!created.ok) return created
        subject = created.value
        subjectsByName.set(subjectName.toLowerCase(), subject)
        summary.subjectsCreated++
      }

      // 4b. Tarea.
      const now = new Date().toISOString()
      const task: Task = {
        id: randomUUID(),
        title: event.summary || 'Actividad de Moodle',
        description: htmlToText(event.description),
        subjectId: subject.id,
        priority: 'medium',
        dueDate: dueDateFromIcal(event.start),
        completed: false,
        source: 'moodle',
        externalUid: event.uid,
        createdAt: now,
        updatedAt: now,
      }
      await this.taskRepository.create(task)
      knownUids.add(event.uid) // por si el mismo UID viniera repetido en el feed
      summary.created++
    }

    return ok(summary)
  }
}
