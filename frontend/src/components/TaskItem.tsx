import type { DragEvent, ReactNode } from 'react'
import type { Subject, Task } from '../types'
import { useSettingsContext } from '../settings/SettingsContext'
import { describeOverdueAgo, formatDueDate, formatTimeOfDay, getNow, isOverdue, isToday } from '../utils/date'
import { PRIORITY_CONFIG } from '../utils/priorityStyles'
import { getSubjectDotClass, SUBJECT_PILL_CLASS } from '../utils/subjectPresets'
import { Badge } from './Badge'
import { iconButtonClass } from './ui'

// =============================================================================
// TaskItem — tarjeta de una tarea (componente «Task card» de Figma)
// =============================================================================
// El MISMO componente se usa en la lista, en las columnas del tablero y en el
// panel del calendario. Lo que cambia entre esos sitios se controla con PROPS
// opcionales (las que llevan `?`): si no se pasan, valen `undefined` y la
// tarjeta se comporta como siempre. Reutilizar un componente garantiza que una
// tarea se vea y funcione igual en todas partes (Nielsen: consistencia).
//
// Una tarea vencida se distingue por TEXTO e icono («Vencida · hace 2 días») y
// un tinte suave de la tarjeta, no solo por color (indicador de Figma).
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

// Iconos de 12 px de las insignias (trazo de `currentColor`).
function BadgeIcon({ path }: { path: string }) {
  return (
    <svg className="size-3 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d={path} />
    </svg>
  )
}

const ICON_CALENDAR = 'M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z'
const ICON_FLAG = 'M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1zM4 22v-7'
const ICON_ALERT = 'M12 8v4m0 4h.01M22 12a10 10 0 11-20 0 10 10 0 0120 0z'
const ICON_CAP = 'M22 10L12 5 2 10l10 5 10-5zM6 12v5c3 3 9 3 12 0v-5'

function Meta({ children }: { children: ReactNode }) {
  return <div className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1.5">{children}</div>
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
  // El formato de hora (24 h / 12 h) es un ajuste de la cuenta; solo cambia cómo se muestra.
  const { settings } = useSettingsContext()

  // «Hoy», «Mañana» o «28 oct», y la hora solo si la tarea tiene una.
  const dueText = task.dueDate ? `${formatDueDate(task.dueDate)}${task.dueTime ? ` · ${formatTimeOfDay(task.dueTime, settings.timeFormat)}` : ''}` : ''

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
        compact ? 'p-3' : 'px-3.5 py-3'
      } ${draggable ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'} ${isDragging ? 'opacity-40' : ''} ${
        overdue ? 'bg-bg-overdue' : 'bg-bg-surface hover:bg-bg-surface-hover'
      }`}
    >
      {/* Casilla redonda: el borde indica la prioridad (rojo alta, ámbar media,
          azul baja); completada = verde con check. El botón mide 44 px en móvil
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
            task.completed ? 'border-status-success-strong bg-status-success-strong text-text-on-accent' : priorityInfo.checkClass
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
        {/* El título es un botón para que el detalle también se abra con el
            teclado (Tab + Intro); el ratón puede pulsar en toda la tarjeta. */}
        <button
          type="button"
          onClick={() => onOpen(task)}
          title="Ver detalle"
          className={`block min-w-0 max-w-full rounded-xs text-left text-card-title break-words ${
            task.completed ? 'text-text-muted line-through' : 'text-text-primary'
          } ${compact ? 'md:pr-14' : ''}`}
        >
          {task.title}
        </button>

        {task.description && (
          <p className={`mt-1 text-body-small text-text-secondary ${compact ? 'line-clamp-1' : 'line-clamp-2'}`}>{task.description}</p>
        )}

        {/* Metadatos agrupados en una sola fila (Gestalt: proximidad) */}
        <Meta>
          {overdue && task.dueDate ? (
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-flex items-center gap-1 rounded-xs bg-status-danger-strong px-1.5 py-0.5 text-overline uppercase text-text-on-accent">
                <BadgeIcon path={ICON_ALERT} />
                Vencida
              </span>
              <span className="text-badge text-status-danger-text">
                {dueText} · {describeOverdueAgo(task.dueDate, getNow().today)}
              </span>
            </span>
          ) : task.dueDate ? (
            <Badge tone={todayDue && !task.completed ? 'success' : 'neutral'}>
              <BadgeIcon path={ICON_CALENDAR} />
              {dueText}
            </Badge>
          ) : (
            // En el tablero la columna «Sin fecha» ya lo dice; en la lista no.
            !compact && (
              <Badge tone="neutral">
                <BadgeIcon path={ICON_CALENDAR} />
                Sin fecha
              </Badge>
            )
          )}

          <Badge className={priorityInfo.badgeClass} title={`Prioridad ${priorityInfo.label.toLowerCase()}`}>
            <BadgeIcon path={ICON_FLAG} />
            {priorityInfo.label}
          </Badge>

          {/* Materia: punto de color + nombre en texto neutro (legible con cualquier
              color). «Sin materia»: punto discontinuo, para no depender solo del color. */}
          {subject && (
            <Badge className={`max-w-full min-w-0 gap-1.5 ${SUBJECT_PILL_CLASS}`}>
              <span className={`size-2 rounded-full shrink-0 ${getSubjectDotClass(subject.color)}`} />
              <span className="truncate">{subject.name}</span>
            </Badge>
          )}
          {task.subjectId === null && (
            <Badge tone="neutral" className="gap-1.5">
              <span className="size-2 rounded-full border border-dashed border-text-muted shrink-0" />
              Sin materia
            </Badge>
          )}

          {task.source === 'moodle' && (
            <Badge tone="warning">
              <BadgeIcon path={ICON_CAP} />
              Moodle
            </Badge>
          )}
        </Meta>
      </div>

      {/* Acciones. En la lista siempre se ven (como en Figma). En las tarjetas
          compactas (tablero) aparecen al pasar el ratón o con el teclado
          (focus-within) y flotan sobre la esquina: un elemento invisible con
          opacity-0 SIGUE ocupando espacio y estrujaría el título. En móvil no
          hay "hover", así que se muestran siempre. */}
      <div
        className={`flex items-center shrink-0 transition-opacity ${
          compact
            ? 'md:absolute md:top-2 md:right-2 md:rounded-sm md:bg-bg-surface md:border md:border-border-subtle md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100'
            : ''
        }`}
      >
        <button type="button" onClick={() => onEdit(task)} className={iconButtonClass} title="Editar tarea" aria-label={`Editar ${task.title}`}>
          <svg className="size-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
          </svg>
        </button>
        <button type="button" onClick={() => onDelete(task.id)} className={iconButtonClass} title="Eliminar tarea" aria-label={`Eliminar ${task.title}`}>
          <svg className="size-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
          </svg>
        </button>
      </div>
    </li>
  )
}
