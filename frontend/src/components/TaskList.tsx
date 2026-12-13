import type { Subject, Task } from '../types'
import { groupTasksByColumn } from '../utils/board'
import type { BoardColumnId } from '../utils/board'
import { TaskItem } from './TaskItem'
import { secondaryButtonClass } from './ui'

// Si se pasa `groupBy`, la lista se reparte en secciones por vencimiento
// (Vencidas · Hoy · Próximos días · Sin fecha · Completadas), como en Figma
// (pantalla 34). Reutiliza la misma regla que el tablero (utils/board.ts).
interface TaskListProps {
  tasks: Task[]
  subjects: Subject[]
  onToggle: (id: string) => void
  onEdit: (task: Task) => void
  onDelete: (id: string) => void
  onOpen: (task: Task) => void
  emptyMessage: string
  onQuickAdd?: () => void
  groupBy?: { today: string; nowTime: string }
}

const SECTIONS: Array<{ id: BoardColumnId; title: string }> = [
  { id: 'overdue', title: 'Vencidas' },
  { id: 'today', title: 'Hoy' },
  { id: 'upcoming', title: 'Próximos días' },
  { id: 'noDate', title: 'Sin fecha' },
  { id: 'completed', title: 'Completadas' },
]

export function TaskList({ tasks, subjects, onToggle, onEdit, onDelete, onOpen, emptyMessage, onQuickAdd, groupBy }: TaskListProps) {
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

  const renderItem = (task: Task) => (
    <TaskItem key={task.id} task={task} subjects={subjects} onToggle={onToggle} onEdit={onEdit} onDelete={onDelete} onOpen={onOpen} />
  )

  if (!groupBy) return <ul className="space-y-2.5">{tasks.map(renderItem)}</ul>

  const groups = groupTasksByColumn(tasks, groupBy.today, groupBy.nowTime)
  return (
    <div className="space-y-4">
      {SECTIONS.filter((section) => groups[section.id].length > 0).map((section) => (
        <section key={section.id} aria-label={section.title}>
          <h4 className="mb-2 text-overline uppercase text-text-muted">{section.title}</h4>
          <ul className="space-y-2">{groups[section.id].map(renderItem)}</ul>
        </section>
      ))}
    </div>
  )
}
