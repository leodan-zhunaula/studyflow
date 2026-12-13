import type { DragEvent } from 'react'
import type { Subject, Task } from '../types'
import { formatDueDate, isOverdue, isToday } from '../utils/date'
import { PRIORITY_CONFIG } from '../utils/priorityStyles'
import { getSubjectPillClass } from '../utils/subjectPresets'
import { PILL_TONE, pillClass } from './ui'

// =============================================================================
// TaskItem — tarjeta de una tarea
// =============================================================================
// El MISMO componente se usa en la lista, en las columnas del tablero y en el
// panel del calendario. Lo que cambia entre esos sitios se controla con PROPS
// opcionales (las que llevan `?`): si no se pasan, valen `undefined` y la
// tarjeta se comporta como siempre. Reutilizar un componente garantiza que una
// tarea se vea y funcione igual en todas partes (Nielsen: consistencia).
// -----------------------------------------------------------------------------

interface TaskItemProps {
  task: Task
  subjects: Subject[]
  onToggle: (id: string) => void
  onEdit: (task: Task) => void
  onDelete: (id: string) => void
  // Abre la ventana con todos los datos de la tarea (clic en la tarjeta).
  onOpen: (task: Task) => void
  // Versión más densa para columnas estrechas (tablero, calendario).
  compact?: boolean
  // Si se pasa, la tarjeta se puede arrastrar (tablero Kanban).
  onDragStart?: (event: DragEvent<HTMLLIElement>, task: Task) => void
  onDragEnd?: () => void
  // true mientras ESTA tarjeta se está arrastrando: se atenúa como "fantasma".
  isDragging?: boolean
}

export function TaskItem({
  task,
  subjects,
  onToggle,
  onEdit,
  onDelete,
  onOpen,
  compact = false,
  onDragStart,
  onDragEnd,
  isDragging = false,
}: TaskItemProps) {
  // `subjectId` puede ser null («Sin materia»). Si trae un id que no está en la
  // lista (p. ej. justo tras borrar la materia), `subject` es undefined y
  // simplemente no se pinta la pastilla.
  const subject = task.subjectId === null ? undefined : subjects.find((s) => s.id === task.subjectId)
  const priorityInfo = PRIORITY_CONFIG[task.priority]
  const overdue = isOverdue(task.dueDate, task.completed, task.dueTime)
  const todayDue = isToday(task.dueDate)
  const draggable = onDragStart !== undefined

  // «Hoy», «Mañana» o «28 oct», y la hora solo si la tarea tiene una.
  const dueText = task.dueDate ? `${formatDueDate(task.dueDate)}${task.dueTime ? ` · ${task.dueTime}` : ''}` : ''

  return (
    <li
      draggable={draggable}
      onDragStart={onDragStart ? (e) => onDragStart(e, task) : undefined}
      onDragEnd={onDragEnd}
      // Clic en cualquier parte de la tarjeta = ver el detalle. Los botones de
      // dentro (casilla, editar, borrar) hacen lo suyo: `closest('button')`
      // detecta que el clic nació en uno de ellos y aquí lo ignoramos. El clic
      // "burbujea" (sube) desde el elemento pulsado hasta sus padres.
      onClick={(e) => {
        if ((e.target as HTMLElement).closest('button')) return
        onOpen(task)
      }}
      className={`group relative flex items-start gap-3 rounded-md border border-border-subtle shadow-sm transition-colors ${
        compact ? 'p-3' : 'p-4'
      } ${draggable ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'} ${isDragging ? 'opacity-40' : ''} ${
        overdue ? 'bg-bg-overdue' : 'bg-bg-surface hover:bg-bg-surface-hover'
      }`}
    >
      {/* Casilla circular: marcar como hecha. El botón mide 44 px en móvil
          (objetivo táctil) pero el círculo que se ve es de 20 px: el margen
          negativo compensa el relleno para no ensanchar la tarjeta. */}
      <button
        type="button"
        onClick={() => onToggle(task.id)}
        aria-label={task.completed ? `Marcar "${task.title}" como pendiente` : `Completar "${task.title}"`}
        title={task.completed ? 'Marcar como pendiente' : 'Marcar como completada'}
        className="-m-3 p-3 md:-m-1 md:p-1 shrink-0 rounded-full"
      >
        <span
          className={`flex size-5 items-center justify-center rounded-full border-2 transition-colors ${
            task.completed
              ? 'border-accent-strong bg-accent-strong text-text-on-accent'
              : task.priority === 'high'
                ? 'border-priority-high hover:bg-priority-high-soft'
                : 'border-border-field hover:bg-accent-soft'
          }`}
        >
          {task.completed && (
            <svg className="size-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
            </svg>
          )}
        </span>
      </button>

      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          {/* El título es un botón para que el detalle también se abra con el
              teclado (Tab + Intro); el ratón puede pulsar en toda la tarjeta. */}
          <button
            type="button"
            onClick={() => onOpen(task)}
            title="Ver detalle"
            className={`min-w-0 rounded-xs text-left text-card-title break-words ${
              task.completed ? 'text-text-muted line-through' : 'text-text-primary'
            }`}
          >
            {task.title}
          </button>

          {/* Acciones. En escritorio aparecen al pasar el ratón o al llegar con
              el teclado (focus-within); en móvil no hay "hover", así que se
              muestran siempre (si no, serían imposibles de usar).
              En tarjetas compactas flotan sobre la esquina (absolute): un
              elemento invisible con opacity-0 SIGUE ocupando espacio y
              estrujaría el título en columnas estrechas. */}
          <div
            className={`flex items-center shrink-0 transition-opacity md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100 ${
              compact ? 'md:absolute md:top-2 md:right-2 md:rounded-sm md:bg-bg-surface md:border md:border-border-subtle' : ''
            }`}
          >
            <button type="button" onClick={() => onEdit(task)} className="inline-flex items-center justify-center size-11 md:size-8 rounded-full text-text-secondary hover:bg-bg-surface-hover hover:text-text-primary" title="Editar tarea" aria-label={`Editar ${task.title}`}>
              <svg className="size-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
              </svg>
            </button>
            <button type="button" onClick={() => onDelete(task.id)} className="inline-flex items-center justify-center size-11 md:size-8 rounded-full text-text-secondary hover:bg-status-danger-soft hover:text-status-danger-text" title="Eliminar tarea" aria-label={`Eliminar ${task.title}`}>
              <svg className="size-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
              </svg>
            </button>
          </div>
        </div>

        {task.description && (
          <p className={`mt-1 text-body-small text-text-secondary ${compact ? 'line-clamp-1' : 'line-clamp-2'}`}>
            {task.description}
          </p>
        )}

        {/* Metadatos agrupados en una sola fila (Gestalt: proximidad) */}
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          {subject && (
            <span className={`${pillClass} max-w-full min-w-0 ${getSubjectPillClass(subject.color)}`}>
              <span className="size-1.5 rounded-full bg-current shrink-0" />
              <span className="truncate">{subject.name}</span>
            </span>
          )}
          {task.subjectId === null && <span className={`${pillClass} ${PILL_TONE.neutral}`}>Sin materia</span>}

          <span className={`${pillClass} ${priorityInfo.badgeClass}`} title={`Prioridad ${priorityInfo.label.toLowerCase()}`}>
            <span className={`size-1.5 rounded-full ${priorityInfo.dotClass}`} />
            {priorityInfo.label}
          </span>

          {task.dueDate ? (
            <span className={`${pillClass} ${overdue ? PILL_TONE.danger : todayDue && !task.completed ? PILL_TONE.accent : PILL_TONE.neutral}`}>
              <svg className="size-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
              </svg>
              {overdue ? `Vencida · ${dueText}` : dueText}
            </span>
          ) : (
            // En el tablero la columna «Sin fecha» ya lo dice; en la lista no.
            !compact && <span className={`${pillClass} ${PILL_TONE.neutral}`}>Sin fecha</span>
          )}
        </div>
      </div>
    </li>
  )
}
