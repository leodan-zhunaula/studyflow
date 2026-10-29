import type { ReactNode } from 'react'
import type { Subject, Task } from '../types'
import { formatDateTime, formatFullDate, isOverdue, isToday } from '../utils/date'
import { PRIORITY_CONFIG } from '../utils/priorityStyles'
import { getSubjectPillClass } from '../utils/subjectPresets'
import { Modal } from './Modal'

// =============================================================================
// TaskDetailModal — ver TODA la información de una tarea (solo lectura)
// =============================================================================
// La tarjeta del tablero recorta la descripción a una o dos líneas. Esta
// ventana la muestra completa, con sus saltos de línea, junto con el resto de
// datos. Reutiliza <Modal> (el marco) igual que el formulario de edición.
//
// PROPS:
//   task      → la tarea a mostrar.
//   subjects  → para buscar el nombre y color de su materia por `subjectId`.
//   onClose   → App lo pasa para cerrar la ventana; aquí solo AVISAMOS.
//   onEdit    → pasar de "ver" a "editar" (App cierra esta ventana y abre la otra).
// -----------------------------------------------------------------------------

interface TaskDetailModalProps {
  task: Task
  subjects: Subject[]
  onClose: () => void
  onEdit: (task: Task) => void
}

// Una fila "etiqueta + valor". <dt> es el término y <dd> su descripción dentro
// de una lista de definiciones <dl>: la etiqueta correcta para pares así.
function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="label-mono text-slate-500">{label}</dt>
      <dd className="mt-1.5 text-sm text-slate-200">{children}</dd>
    </div>
  )
}

export function TaskDetailModal({ task, subjects, onClose, onEdit }: TaskDetailModalProps) {
  const subject = subjects.find((s) => s.id === task.subjectId)
  const priority = PRIORITY_CONFIG[task.priority]
  const overdue = isOverdue(task.dueDate, task.completed)

  // Estado en una sola palabra, con el mismo criterio que usa el tablero.
  let status = 'Pendiente'
  let statusClass = 'bg-white/[0.04] text-slate-300 border-white/10'
  if (task.completed) {
    status = 'Completada'
    statusClass = 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
  } else if (overdue) {
    status = 'Vencida'
    statusClass = 'bg-rose-950/60 text-rose-300 border-rose-500/40'
  } else if (isToday(task.dueDate)) {
    status = 'Vence hoy'
    statusClass = 'bg-cyan-950/60 text-cyan-300 border-cyan-500/40'
  }

  return (
    <Modal eyebrow="Detalle de la tarea" title={task.title} onClose={onClose}>
      <dl className="space-y-5">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-[11px] font-medium ${statusClass}`}>
            {status}
          </span>
          {subject && (
            <span
              className={`inline-flex items-center gap-1.5 max-w-full min-w-0 px-2.5 py-0.5 rounded-full border text-[11px] font-medium ${getSubjectPillClass(subject.color)}`}
            >
              <span className="w-1.5 h-1.5 rounded-full bg-current opacity-80 shrink-0" />
              <span className="truncate">{subject.name}</span>
            </span>
          )}
          <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[11px] font-medium ${priority.badgeClass}`}>
            <span className={`w-1.5 h-1.5 rounded-full ${priority.dotClass}`} />
            Prioridad {priority.label.toLowerCase()}
          </span>
        </div>

        <Field label="Descripción">
          {task.description ? (
            // pre-wrap respeta los saltos de línea de la descripción;
            // overflow-wrap:anywhere parte las URLs largas en vez de desbordar.
            <p className="whitespace-pre-wrap [overflow-wrap:anywhere] leading-relaxed">{task.description}</p>
          ) : (
            <p className="text-slate-500">Sin descripción.</p>
          )}
        </Field>

        <Field label="Fecha límite">
          {task.dueDate ? <span className="first-letter:uppercase inline-block">{formatFullDate(task.dueDate)}</span> : <span className="text-slate-500">Sin fecha límite.</span>}
        </Field>

        <div className="grid grid-cols-2 gap-4">
          <Field label="Creada">
            <span className="text-xs text-slate-400">{formatDateTime(task.createdAt)}</span>
          </Field>
          <Field label="Última modificación">
            <span className="text-xs text-slate-400">{formatDateTime(task.updatedAt)}</span>
          </Field>
        </div>
      </dl>

      <div className="mt-6 flex justify-end gap-2">
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-2 rounded-full text-xs font-semibold text-slate-300 hover:text-white hover:bg-white/[0.08] transition-colors"
        >
          Cerrar
        </button>
        <button
          type="button"
          onClick={() => onEdit(task)}
          className="px-4 py-2 rounded-full text-xs font-semibold text-white bg-gradient-to-r from-blue-600/80 to-cyan-500/80 shadow-md shadow-blue-500/20 transition-all"
        >
          Editar
        </button>
      </div>
    </Modal>
  )
}
