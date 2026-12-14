// Datos de prueba compartidos por los tests de Revisión (misma forma que la API real).
import type { ReviewItem } from '../../api/review'
import { DEFAULT_SETTINGS } from '../../settings/types'
import type { MoodleConnection } from '../../settings/types'
import type { Subject, Task } from '../../types'

export const NOW = new Date(2026, 11, 12, 16, 0) // sábado 12 dic 2026, 16:00
export const at = (d: number, h = 0, m = 0, mo = 12) => new Date(2026, mo - 1, d, h, m).toISOString()

export const subjects: Subject[] = [
  { id: 'redes', name: 'Redes', color: 'blue' },
  { id: 'etica', name: 'Ética', color: 'rose' },
]

export const task = (id: string, over: Partial<Task> = {}): Task => ({
  id, title: `Tarea ${id}`, description: '', subjectId: null, priority: 'medium', dueDate: null, dueTime: null, completed: false, source: 'moodle',
  linkedToMoodle: true, moodleUpdatedAt: null, externalUrl: null, createdAt: '', updatedAt: '', ...over,
})

export const review = (id: string, over: Partial<ReviewItem> = {}): ReviewItem => ({
  id, type: 'missing', taskId: 't1', otherTaskId: null, subjectId: null, similarSubjectId: null, courseCode: null, importedTaskCount: null,
  similarity: null, changes: null, createdAt: at(12, 15, 58), keptAt: null, autoDeleteAt: null, ...over,
})

export const settings = { ...DEFAULT_SETTINGS }

export const connected: MoodleConnection = {
  configured: true, domain: 'aulavirtual.ug.edu.ec', lastSyncAt: at(12, 15, 58), lastSyncEvents: 24, lastError: null,
  lastSyncSummary: {
    processed: 24, created: 3, updated: 5, skipped: 13, dismissed: 1, archived: 0, restored: 0, incomplete: 0, subjectsCreated: 2,
    review: { missing: 2, duplicate: 1, changed: 2, subject: 0, returned: 0 }, duplicatesDiscarded: 2,
  },
  reviewCount: 5, reviewCounts: { missing: 2, duplicate: 1, changed: 2, subject: 0 },
}
