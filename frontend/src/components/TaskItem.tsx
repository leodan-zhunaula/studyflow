import type { Priority, Subject, Task } from "../types";

// =============================================================================
// TaskItem — dibuja UNA tarea
// =============================================================================
// Un componente "de presentación": no guarda estado propio. Recibe la tarea y
// las acciones por props, y solo avisa al padre cuando el usuario hace clic.
// Esto lo hace fácil de entender, de reutilizar y de probar.
interface TaskItemProps {
  task: Task;
  // Lista de materias (de la API) para mostrar el nombre y color de la suya.
  subjects: Subject[];
  onToggle: (id: string) => void;
  onEdit: (task: Task) => void;
  onDelete: (id: string) => void;
}

// `Record<Priority, ...>` es un objeto cuyas claves son EXACTAMENTE los valores
// de Priority. Si algún día agregas 'urgent' a Priority y olvidas ponerlo aquí,
// TypeScript te marcará error. Es una red de seguridad muy útil.
const PRIORITY_LABEL: Record<Priority, string> = {
  low: "Baja",
  medium: "Media",
  high: "Alta",
};

const PRIORITY_STYLE: Record<Priority, string> = {
  low: "bg-slate-100 text-slate-700",
  medium: "bg-amber-100 text-amber-800",
  high: "bg-red-100 text-red-800",
};

export function TaskItem({
  task,
  subjects,
  onToggle,
  onEdit,
  onDelete,
}: TaskItemProps) {
  // `find` devuelve la primera materia que cumpla la condición, o `undefined`
  // si no hay ninguna. TypeScript lo sabe y te obliga a considerar ese caso
  // (por eso más abajo usamos `subject?.name`).
  const subject = subjects.find((s) => s.id === task.subjectId);

  return (
    <li className="flex items-start gap-3 rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
      <input
        type="checkbox"
        checked={task.completed}
        // Pasamos una función flecha para llamar a onToggle con el id de ESTA
        // tarea. Escribir onChange={onToggle(task.id)} la ejecutaría de
        // inmediato al dibujar: error clásico.
        onChange={() => onToggle(task.id)}
        className="mt-1 h-5 w-5 cursor-pointer"
        aria-label={`Marcar "${task.title}" como hecha`}
      />

      {/* `min-w-0` permite que el texto largo se corte en vez de ensanchar la tarjeta en el celular. */}
      <div className="min-w-0 flex-1">
        {/* Si está completada, tachamos el título y lo atenuamos. Las clases
            se eligen con un operador ternario: condición ? siSí : siNo */}
        <p
          className={`font-medium ${task.completed ? "text-slate-400 line-through" : "text-slate-900"}`}
        >
          {task.title}
        </p>

        {task.description && (
          <p className="mt-1 text-sm text-slate-600">{task.description}</p>
        )}

        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
          {/* `subject?.name`: el `?.` ("encadenamiento opcional") evita un
              error si subject es undefined. */}
          <span
            className={`rounded-full px-2 py-0.5 ${subject?.color ?? "bg-slate-100 text-slate-700"}`}
          >
            {subject?.name ?? "Sin materia"}
          </span>
          <span
            className={`rounded-full px-2 py-0.5 ${PRIORITY_STYLE[task.priority]}`}
          >
            Prioridad {PRIORITY_LABEL[task.priority]}
          </span>
          {task.dueDate && (
            <span className="text-slate-500">Vence: {task.dueDate}</span>
          )}
        </div>
      </div>

      <div className="flex gap-1">
        <button
          type="button"
          onClick={() => onEdit(task)}
          className="rounded-md px-2 py-1 text-sm text-blue-700 hover:bg-blue-50"
        >
          Editar
        </button>
        <button
          type="button"
          onClick={() => onDelete(task.id)}
          className="rounded-md px-2 py-1 text-sm text-red-700 hover:bg-red-50"
        >
          Borrar
        </button>
      </div>
    </li>
  );
}
