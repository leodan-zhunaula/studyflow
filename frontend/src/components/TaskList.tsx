import type { Subject, Task } from '../types'
import { TaskItem } from './TaskItem'
import { secondaryButtonClass } from './ui'

interface TaskListProps {
  tasks: Task[]
  subjects: Subject[]
  onToggle: (id: string) => void
  onEdit: (task: Task) => void
  onDelete: (id: string) => void
  onOpen: (task: Task) => void
  emptyMessage: string
  onQuickAdd?: () => void
}

export function TaskList({ tasks, subjects, onToggle, onEdit, onDelete, onOpen, emptyMessage, onQuickAdd }: TaskListProps) {
  if (tasks.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-border-strong bg-bg-surface p-10 text-center flex flex-col items-center justify-center">
        <div className="size-12 rounded-md bg-accent-soft flex items-center justify-center mb-3 text-accent-text">
          <svg className="size-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
        </div>
        <h4 className="text-label-strong text-text-primary">Nada por aquí</h4>
        <p className="mt-1 text-body-small text-text-secondary max-w-sm">{emptyMessage}</p>
        {onQuickAdd && (
          <button type="button" onClick={onQuickAdd} className={`mt-4 ${secondaryButtonClass}`}>
            + Añadir tarea
          </button>
        )}
      </div>
    )
  }

  return (
    <ul className="space-y-2.5">
      {tasks.map((task) => (
        <TaskItem key={task.id} task={task} subjects={subjects} onToggle={onToggle} onEdit={onEdit} onDelete={onDelete} onOpen={onOpen} />
      ))}
    </ul>
  )
}
