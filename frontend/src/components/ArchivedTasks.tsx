import { useState } from 'react'
import type { ArchivedTask, Subject } from '../types'
import { describeDeadline } from '../utils/archive'
import { formatDueDate } from '../utils/date'
import { getSubjectPillClass } from '../utils/subjectPresets'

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
      <h3 className="label-mono text-slate-500">Archivadas ({tasks.length})</h3>
      {tasks.length === 0 ? (
        <p className="text-xs text-slate-500">
          Nada que revisar. Aquí aparecen las tareas que desaparecen de tu calendario de Moodle.
        </p>
      ) : (
        <ul className="space-y-2.5">
          {tasks.map((task) => {
            const subject = subjects.find((s) => s.id === task.subjectId)
            return (
              <li key={task.id} className="rounded-2xl border border-white/[0.08] bg-white/[0.02] p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-3 flex-wrap">
                  <p className="min-w-0 text-sm font-medium text-slate-300 break-words">{task.title}</p>
                  <span
                    className={`px-2 py-0.5 rounded-full border text-[11px] font-medium whitespace-nowrap ${
                      task.readyToDelete
                        ? 'border-rose-400/40 bg-rose-500/10 text-rose-200'
                        : 'border-amber-400/40 bg-amber-500/10 text-amber-200'
                    }`}
                  >
                    {describeDeadline(task, reference)}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {subject && (
                    <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border text-[11px] font-medium ${getSubjectPillClass(subject.color)}`}>
                      <span className="w-1.5 h-1.5 rounded-full bg-current opacity-80 shrink-0" />
                      {subject.name}
                    </span>
                  )}
                  <span className="px-2 py-0.5 rounded-full border border-white/[0.08] bg-white/[0.04] font-mono text-[11px] text-slate-400">
                    {formatDueDate(task.dueDate)}
                  </span>
                  {task.completed && <span className="text-[11px] text-slate-500">Completada</span>}
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => onConfirm(task.id)}
                    aria-label={`Confirmar ${task.title}`}
                    title="Devolver a mis tareas; no se volverá a archivar"
                    className="min-h-[36px] px-3 rounded-full text-xs font-semibold text-emerald-100 bg-emerald-500/15 border border-emerald-400/30 hover:bg-emerald-500/25 transition-colors"
                  >
                    Confirmar
                  </button>
                  <button
                    type="button"
                    onClick={() => onDelete(task.id)}
                    disabled={!task.readyToDelete}
                    aria-label={`Borrar ${task.title}`}
                    title={task.readyToDelete ? 'Borrar definitivamente' : 'Se puede borrar al terminar los 2 días de revisión'}
                    className="min-h-[36px] px-3 rounded-full text-xs font-semibold text-rose-100 bg-rose-500/15 border border-rose-400/30 hover:bg-rose-500/25 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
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
