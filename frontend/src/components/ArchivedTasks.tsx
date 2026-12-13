import { useState } from 'react'
import type { ArchivedTask, Subject } from '../types'
import { describeDeadline } from '../utils/archive'
import { formatDueDate } from '../utils/date'
import { getSubjectPillClass } from '../utils/subjectPresets'
import { PILL_TONE, dangerButtonClass, pillClass, secondaryButtonClass } from './ui'

// =============================================================================
// ArchivedTasks — sección "Archivadas" de la página de Moodle
// =============================================================================
// Tareas importadas que dejaron de venir en el calendario. No salen en la
// lista, el Kanban, el calendario ni las métricas (el backend no las devuelve
// en GET /api/tasks). Aquí decides qué hacer con cada una:
//   - Confirmar → vuelve a tus tareas y no se vuelve a archivar.
//   - Borrar    → solo cuando pasaron los 2 días de revisión. Ya no se reimporta.
//
// Es un componente "tonto" (presentacional): no llama a la API. Recibe los
// datos y AVISA con onConfirm/onDelete; quien lo usa decide qué hacer.
// -----------------------------------------------------------------------------

interface ArchivedTasksProps {
  tasks: ArchivedTask[]
  subjects: Subject[]
  onConfirm: (id: string) => void
  onDelete: (id: string) => void
  // Prop opcional para las pruebas; en la app es "ahora".
  now?: Date
}

export function ArchivedTasks({ tasks, subjects, onConfirm, onDelete, now }: ArchivedTasksProps) {
  // Leer el reloj (new Date()) en cada render es "impuro": el resultado
  // cambiaría solo con volver a dibujar. Con useState(() => ...) se lee UNA vez,
  // al montar la sección, y queda fijo. Para un plazo en días, sobra.
  const [mountedAt] = useState(() => new Date())
  const reference = now ?? mountedAt

  return (
    <div className="space-y-2.5">
      <h3 className="text-overline uppercase tracking-wide text-text-muted">Archivadas ({tasks.length})</h3>
      {tasks.length === 0 ? (
        <p className="text-body-small text-text-secondary">
          Nada que revisar. Aquí aparecen las tareas que desaparecen de tu calendario de Moodle.
        </p>
      ) : (
        <ul className="space-y-2.5">
          {tasks.map((task) => {
            const subject = subjects.find((s) => s.id === task.subjectId)
            return (
              <li key={task.id} className="rounded-md border border-border-subtle bg-bg-surface p-4 shadow-sm space-y-2.5">
                <div className="flex items-start justify-between gap-3 flex-wrap">
                  <p className="min-w-0 text-card-title text-text-primary break-words">{task.title}</p>
                  <span
                    className={`${pillClass} ${task.readyToDelete ? PILL_TONE.danger : PILL_TONE.warning}`}
                  >
                    {describeDeadline(task, reference)}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {subject && (
                    <span className={`${pillClass} ${getSubjectPillClass(subject.color)}`}>
                      <span className="size-1.5 rounded-full bg-current shrink-0" />
                      {subject.name}
                    </span>
                  )}
                  <span className={`${pillClass} ${PILL_TONE.neutral}`}>
                    {formatDueDate(task.dueDate)}
                  </span>
                  {task.completed && <span className="text-badge text-text-muted">Completada</span>}
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => onConfirm(task.id)}
                    aria-label={`Confirmar ${task.title}`}
                    title="Devolver a mis tareas; no se volverá a archivar"
                    className={secondaryButtonClass}
                  >
                    Confirmar
                  </button>
                  <button
                    type="button"
                    onClick={() => onDelete(task.id)}
                    disabled={!task.readyToDelete}
                    aria-label={`Borrar ${task.title}`}
                    title={task.readyToDelete ? 'Borrar definitivamente' : 'Se puede borrar al terminar los 2 días de revisión'}
                    className={dangerButtonClass}
                  >
                    Borrar
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
