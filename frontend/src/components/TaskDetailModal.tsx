import type { ReactNode } from 'react'
import type { Subject, Task } from '../types'
import { formatDateTime, formatFullDate, isOverdue, isToday } from '../utils/date'
import { PRIORITY_CONFIG } from '../utils/priorityStyles'
import { getSubjectPillClass } from '../utils/subjectPresets'
import { Modal } from './Modal'
import { PILL_TONE, ghostButtonClass, pillClass, primaryButtonClass } from './ui'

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
      <dt className="text-overline uppercase tracking-wide text-text-muted">{label}</dt>
      <dd className="mt-1.5 text-body text-text-primary">{children}</dd>
    </div>
  )
}

export function TaskDetailModal({ task, subjects, onClose, onEdit }: TaskDetailModalProps) {
  const subject = task.subjectId === null ? undefined : subjects.find((s) => s.id === task.subjectId)
  const priority = PRIORITY_CONFIG[task.priority]
  const overdue = isOverdue(task.dueDate, task.completed, task.dueTime)

  // Estado en una sola palabra, con el mismo criterio que usa el tablero.
  let status = 'Pendiente'
  let statusClass: string = PILL_TONE.neutral
  if (task.completed) {
    status = 'Completada'
    statusClass = PILL_TONE.success
  } else if (overdue) {
    status = 'Vencida'
    statusClass = PILL_TONE.danger
  } else if (isToday(task.dueDate)) {
    status = 'Vence hoy'
    statusClass = PILL_TONE.accent
  }

  return (
    <Modal eyebrow="Detalle de la tarea" title={task.title} onClose={onClose}>
      <dl className="space-y-5">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className={`${pillClass} ${statusClass}`}>{status}</span>
          {subject && (
            <span className={`${pillClass} max-w-full min-w-0 ${getSubjectPillClass(subject.color)}`}>
              <span className="size-1.5 rounded-full bg-current shrink-0" />
              <span className="truncate">{subject.name}</span>
            </span>
          )}
          {task.subjectId === null && <span className={`${pillClass} ${PILL_TONE.neutral}`}>Sin materia</span>}
          <span className={`${pillClass} ${priority.badgeClass}`}>
            <span className={`size-1.5 rounded-full ${priority.dotClass}`} />
            Prioridad {priority.label.toLowerCase()}
          </span>
        </div>

        <Field label="Descripción">
          {task.description ? (
            // pre-wrap respeta los saltos de línea de la descripción;
            // overflow-wrap:anywhere parte las URLs largas en vez de desbordar.
            <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{task.description}</p>
          ) : (
            <p className="text-text-muted">Sin descripción.</p>
          )}
        </Field>

        <Field label="Fecha límite">
          {task.dueDate ? (
            <span>
              <span className="first-letter:uppercase inline-block">{formatFullDate(task.dueDate)}</span>
              {/* Sin hora, la tarea vence a las 23:59 (contrato § 2.1). */}
              {' · '}
              {task.dueTime ?? 'Fin del día (23:59)'}
            </span>
          ) : (
            <span className="text-text-muted">Sin fecha límite.</span>
          )}
        </Field>

        <div className="grid grid-cols-2 gap-4">
          <Field label="Creada">
            <span className="text-body-small text-text-secondary">{formatDateTime(task.createdAt)}</span>
          </Field>
          <Field label="Última modificación">
            <span className="text-body-small text-text-secondary">{formatDateTime(task.updatedAt)}</span>
          </Field>
        </div>
      </dl>

      <div className="mt-6 flex justify-end gap-2">
        <button type="button" onClick={onClose} className={ghostButtonClass}>
          Cerrar
        </button>
        <button type="button" onClick={() => onEdit(task)} className={primaryButtonClass}>
          Editar
        </button>
      </div>
    </Modal>
  )
}
