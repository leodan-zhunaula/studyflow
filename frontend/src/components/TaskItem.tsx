import type { DragEvent } from 'react'
import type { Subject, Task } from '../types'
import { formatDueDate, isOverdue, isToday } from '../utils/date'
import { PRIORITY_CONFIG } from '../utils/priorityStyles'
import { getSubjectPillClass } from '../utils/subjectPresets'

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
  const subject = subjects.find((s) => s.id === task.subjectId)
  const priorityInfo = PRIORITY_CONFIG[task.priority]
  const overdue = isOverdue(task.dueDate, task.completed)
  const todayDue = isToday(task.dueDate)
  const draggable = onDragStart !== undefined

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
      className={`group relative flex items-start gap-3 rounded-2xl border backdrop-blur-xl transition-all duration-200 ${
        compact ? 'p-3' : 'p-4'
      } ${draggable ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'} ${isDragging ? 'opacity-40 scale-[0.98]' : ''} ${
        task.completed
          ? 'bg-white/[0.015] border-white/[0.05] opacity-70'
          : 'bg-white/[0.04] hover:bg-white/[0.07] border-white/[0.08] hover:border-cyan-500/30 hover:shadow-lg hover:shadow-blue-950/30 hover:-translate-y-px'
      }`}
    >
      {/* Casilla circular: marcar como hecha */}
      <button
        type="button"
        onClick={() => onToggle(task.id)}
        aria-label={task.completed ? `Marcar "${task.title}" como pendiente` : `Completar "${task.title}"`}
        title={task.completed ? 'Marcar como pendiente' : 'Marcar como completada'}
        className={`mt-0.5 w-5 h-5 rounded-full shrink-0 flex items-center justify-center transition-all ${
          task.completed
            ? 'bg-gradient-to-tr from-cyan-500 to-blue-500 border border-cyan-300 shadow-[0_0_10px_rgba(6,182,212,0.6)]'
            : `border-2 hover:bg-cyan-500/10 ${task.priority === 'high' ? 'border-rose-400/70 hover:border-rose-300' : 'border-slate-500 hover:border-cyan-400'}`
        }`}
      >
        {task.completed && (
          <svg className="w-3.5 h-3.5 text-slate-950" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
          </svg>
        )}
      </button>

      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          {/* El título es un botón para que el detalle también se abra con el
              teclado (Tab + Intro); el ratón puede pulsar en toda la tarjeta. */}
          <button
            type="button"
            onClick={() => onOpen(task)}
            title="Ver detalle"
            className={`min-w-0 text-left text-sm font-medium leading-snug break-words focus-visible:outline-2 focus-visible:outline-cyan-400/70 rounded ${
              task.completed ? 'text-slate-500 line-through' : 'text-slate-100'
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
            className={`flex items-center gap-0.5 shrink-0 transition-opacity md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100 ${
              compact ? 'md:absolute md:top-2 md:right-2 md:rounded-lg md:bg-ink-800/95 md:border md:border-white/10' : ''
            }`}
          >
            <button
              type="button"
              onClick={() => onEdit(task)}
              className="p-1 rounded-lg text-slate-400 hover:text-cyan-300 hover:bg-white/[0.08] transition-colors"
              title="Editar tarea"
              aria-label={`Editar ${task.title}`}
            >
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
              </svg>
            </button>
            <button
              type="button"
              onClick={() => onDelete(task.id)}
              className="p-1 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
              title="Eliminar tarea"
              aria-label={`Eliminar ${task.title}`}
            >
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
              </svg>
            </button>
          </div>
        </div>

        {task.description && (
          <p className={`mt-1 text-xs text-slate-400 leading-relaxed ${compact ? 'line-clamp-1' : 'line-clamp-2'}`}>
            {task.description}
          </p>
        )}

        {/* Metadatos agrupados en una sola fila (Gestalt: proximidad) */}
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          {subject && (
            <span className={`inline-flex items-center gap-1.5 max-w-full min-w-0 px-2 py-0.5 rounded-full border text-[11px] font-medium ${getSubjectPillClass(subject.color)}`}>
              <span className="w-1.5 h-1.5 rounded-full bg-current opacity-80 shrink-0" />
              <span className="truncate">{subject.name}</span>
            </span>
          )}

          <span
            className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border text-[11px] font-medium ${priorityInfo.badgeClass}`}
            title={`Prioridad ${priorityInfo.label.toLowerCase()}`}
          >
            <span className={`w-1.5 h-1.5 rounded-full ${priorityInfo.dotClass}`} />
            {priorityInfo.label}
          </span>

          {task.dueDate && (
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border font-mono text-[11px] whitespace-nowrap ${
                overdue
                  ? 'bg-rose-950/60 text-rose-300 border-rose-500/40'
                  : todayDue && !task.completed
                    ? 'bg-cyan-950/60 text-cyan-300 border-cyan-500/40'
                    : 'bg-white/[0.04] text-slate-400 border-white/[0.08]'
              }`}
            >
              <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
              </svg>
              {overdue ? `Vencida · ${formatDueDate(task.dueDate)}` : formatDueDate(task.dueDate)}
            </span>
          )}
        </div>
      </div>
    </li>
  )
}
