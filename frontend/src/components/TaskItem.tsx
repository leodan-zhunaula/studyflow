import type { Priority, Subject, Task } from '../types'
import { formatDueDate, isOverdue, isToday } from '../utils/date'

interface TaskItemProps {
  task: Task
  subjects: Subject[]
  onToggle: (id: string) => void
  onEdit: (task: Task) => void
  onDelete: (id: string) => void
}

const PRIORITY_CONFIG: Record<Priority, { label: string; badgeClass: string; dotClass: string }> = {
  high: {
    label: 'Alta',
    badgeClass: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
    dotClass: 'bg-rose-400 shadow-[0_0_6px_rgba(244,63,94,0.6)]',
  },
  medium: {
    label: 'Media',
    badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    dotClass: 'bg-amber-400 shadow-[0_0_6px_rgba(245,158,11,0.6)]',
  },
  low: {
    label: 'Baja',
    badgeClass: 'bg-slate-500/15 text-slate-300 border-slate-500/30',
    dotClass: 'bg-slate-400',
  },
}

export function TaskItem({ task, subjects, onToggle, onEdit, onDelete }: TaskItemProps) {
  const subject = subjects.find((s) => s.id === task.subjectId)
  const priorityInfo = PRIORITY_CONFIG[task.priority]
  const overdue = isOverdue(task.dueDate, task.completed)
  const todayDue = isToday(task.dueDate)

  return (
    <li
      className={`group relative flex items-start gap-3.5 p-4 rounded-2xl transition-all duration-200 border backdrop-blur-xl ${
        task.completed
          ? 'bg-white/[0.015] border-white/[0.04] opacity-65'
          : 'bg-white/[0.035] hover:bg-white/[0.07] border-white/[0.08] hover:border-cyan-500/30 shadow-sm hover:shadow-lg hover:shadow-blue-950/20'
      }`}
    >
      {/* Todoist-Style Circular Checkbox */}
      <button
        type="button"
        onClick={() => onToggle(task.id)}
        aria-label={task.completed ? 'Marcar como pendiente' : 'Marcar como completada'}
        className={`mt-0.5 w-5 h-5 rounded-full shrink-0 flex items-center justify-center transition-all cursor-pointer ${
          task.completed
            ? 'bg-gradient-to-tr from-cyan-500 to-blue-500 border border-cyan-300 text-white shadow-[0_0_10px_rgba(6,182,212,0.6)]'
            : 'border-2 border-slate-500 hover:border-cyan-400 hover:bg-cyan-500/10'
        }`}
      >
        {task.completed && (
          <svg className="w-3.5 h-3.5 text-slate-950 stroke-[3]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
          </svg>
        )}
      </button>

      {/* Task Content */}
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <p
            className={`text-sm font-medium leading-snug tracking-normal transition-all ${
              task.completed ? 'text-slate-500 line-through' : 'text-slate-100 group-hover:text-white'
            }`}
          >
            {task.title}
          </p>

          {/* Action buttons on hover */}
          <div className="opacity-0 group-hover:opacity-100 focus-within:opacity-100 flex items-center gap-1 transition-opacity shrink-0">
            <button
              type="button"
              onClick={() => onEdit(task)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-cyan-300 hover:bg-white/[0.08] transition-colors"
              title="Editar tarea"
              aria-label={`Editar ${task.title}`}
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
              </svg>
            </button>
            <button
              type="button"
              onClick={() => onDelete(task.id)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
              title="Eliminar tarea"
              aria-label={`Eliminar ${task.title}`}
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
              </svg>
            </button>
          </div>
        </div>

        {task.description && (
          <p className="mt-1 text-xs text-slate-400 line-clamp-2 leading-relaxed">
            {task.description}
          </p>
        )}

        {/* Metadata Chips / Badges */}
        <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[11px]">
          {/* Subject / Etiqueta badge */}
          {subject && (
            <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[11px] font-medium shadow-xs ${subject.color}`}>
              <span className="w-1.5 h-1.5 rounded-full bg-current opacity-80" />
              {subject.name}
            </span>
          )}

          {/* Priority badge */}
          <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border text-[11px] font-medium ${priorityInfo.badgeClass}`}>
            <span className={`w-1.5 h-1.5 rounded-full ${priorityInfo.dotClass}`} />
            {priorityInfo.label}
          </span>

          {/* Due date badge */}
          {task.dueDate && (
            <span
              className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border text-[11px] font-medium ${
                overdue
                  ? 'bg-rose-950/70 text-rose-300 border-rose-500/40 font-semibold'
                  : todayDue
                    ? 'bg-sky-950/70 text-sky-300 border-sky-500/40'
                    : 'bg-white/[0.04] text-slate-400 border-white/[0.08]'
              }`}
            >
              <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
              </svg>
              {overdue ? `Vencida: ${formatDueDate(task.dueDate)}` : formatDueDate(task.dueDate)}
            </span>
          )}
        </div>
      </div>
    </li>
  )
}
