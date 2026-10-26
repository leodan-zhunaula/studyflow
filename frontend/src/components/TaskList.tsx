import type { Subject, Task } from '../types'
import { TaskItem } from './TaskItem'

interface TaskListProps {
  tasks: Task[]
  subjects: Subject[]
  onToggle: (id: string) => void
  onEdit: (task: Task) => void
  onDelete: (id: string) => void
  onQuickAdd?: () => void
}

export function TaskList({
  tasks,
  subjects,
  onToggle,
  onEdit,
  onDelete,
  onQuickAdd,
}: TaskListProps) {
  if (tasks.length === 0) {
    return (
      <div className="rounded-3xl border border-dashed border-white/[0.12] bg-white/[0.02] p-10 text-center backdrop-blur-xl flex flex-col items-center justify-center">
        <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-blue-600/20 to-cyan-500/20 border border-blue-500/30 flex items-center justify-center mb-3 text-cyan-400">
          <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
        </div>
        <h4 className="text-sm font-semibold text-white">Todo al día</h4>
        <p className="mt-1 text-xs text-slate-400 max-w-sm">
          No hay tareas en esta vista. Disfruta tu tiempo o crea una nueva tarea para continuar avanzando.
        </p>
        {onQuickAdd && (
          <button
            type="button"
            onClick={onQuickAdd}
            className="mt-4 px-4 py-2 rounded-xl text-xs font-semibold text-white bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 transition-all cursor-pointer"
          >
            + Añadir tarea aquí
          </button>
        )}
      </div>
    )
  }

  return (
    <ul className="space-y-2.5">
      {tasks.map((task) => (
        <TaskItem
          key={task.id}
          task={task}
          subjects={subjects}
          onToggle={onToggle}
          onEdit={onEdit}
          onDelete={onDelete}
        />
      ))}
    </ul>
  )
}
