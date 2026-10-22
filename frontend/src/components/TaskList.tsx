import type { Subject, Task } from '../types'
import { TaskItem } from './TaskItem'

// =============================================================================
// TaskList — dibuja la lista de tareas
// =============================================================================
// Recibe la lista y las mismas acciones, y se las "reenvía" a cada TaskItem.
// (Pasar props por varios niveles se llama "prop drilling"; con pocos niveles
// es lo más simple y no necesitas librerías extra.)
interface TaskListProps {
  tasks: Task[]
  subjects: Subject[]
  onToggle: (id: string) => void
  onEdit: (task: Task) => void
  onDelete: (id: string) => void
}

export function TaskList({ tasks, subjects, onToggle, onEdit, onDelete }: TaskListProps) {
  // Estado vacío: heurística de Nielsen "ayuda y documentación" — decimos al
  // usuario qué hacer en vez de mostrar una pantalla en blanco.
  if (tasks.length === 0) {
    return (
      <p className="rounded-lg border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">
        Aún no tienes tareas. Crea la primera con el formulario.
      </p>
    )
  }

  return (
    <ul className="space-y-3">
      {/* `key` va en el elemento más externo que devuelve el map. */}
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
