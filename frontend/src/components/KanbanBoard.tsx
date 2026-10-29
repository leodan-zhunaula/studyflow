import { useState } from 'react'
import type { DragEvent } from 'react'
import type { Subject, Task } from '../types'
import { BOARD_COLUMNS, getTaskMove, groupTasksByColumn } from '../utils/board'
import type { BoardColumnId } from '../utils/board'
import { TaskItem } from './TaskItem'

// =============================================================================
// KanbanBoard — tablero de columnas con arrastrar y soltar
// =============================================================================
// Usamos la API nativa de "Drag and Drop" de HTML5 (sin librerías). Funciona
// con cuatro eventos:
//   1. dragstart (en la tarjeta)  → empieza el arrastre; guardamos qué tarea es.
//   2. dragover  (en la columna)  → el ratón pasa por encima. Por defecto el
//      navegador PROHÍBE soltar; llamar a `preventDefault()` lo permite. Así
//      decidimos qué columnas aceptan la tarjeta.
//   3. drop      (en la columna)  → se suelta; aplicamos el cambio.
//   4. dragend   (en la tarjeta)  → termina (con o sin éxito); limpiamos.
// Limitación conocida: en pantallas táctiles el arrastre nativo no es fiable;
// ahí se usa la casilla (completar) o "Editar" (cambiar fecha).
// -----------------------------------------------------------------------------

interface KanbanBoardProps {
  tasks: Task[] // ya filtradas y ordenadas por App
  subjects: Subject[]
  today: string
  onToggle: (id: string) => void
  onEdit: (task: Task) => void
  onDelete: (id: string) => void
  onOpen: (task: Task) => void
  onMove: (task: Task, column: BoardColumnId) => void
  onAdd: (column: BoardColumnId) => void
}

const EMPTY_MESSAGES: Record<BoardColumnId, string> = {
  overdue: 'Nada vencido. Vas al día.',
  today: 'Nada para hoy.',
  upcoming: 'Sin tareas programadas.',
  noDate: 'Todo tiene fecha.',
  completed: 'Arrastra aquí lo que termines.',
}

export function KanbanBoard({ tasks, subjects, today, onToggle, onEdit, onDelete, onOpen, onMove, onAdd }: KanbanBoardProps) {
  // Estado LOCAL del tablero: solo le importa a este componente, por eso vive
  // aquí y no en App. `string | null`: id de la tarea arrastrada o nada.
  const [draggingId, setDraggingId] = useState<string | null>(null)
  const [overColumn, setOverColumn] = useState<BoardColumnId | null>(null)

  const columns = groupTasksByColumn(tasks, today)
  const draggingTask = tasks.find((t) => t.id === draggingId) ?? null

  function handleDragStart(event: DragEvent<HTMLLIElement>, task: Task) {
    // Firefox no inicia el arrastre si no se guarda ALGÚN dato.
    event.dataTransfer.setData('text/plain', task.id)
    event.dataTransfer.effectAllowed = 'move'
    setDraggingId(task.id)
  }

  function resetDrag() {
    setDraggingId(null)
    setOverColumn(null)
  }

  // ¿Se puede soltar la tarea arrastrada en esta columna? Reutiliza la misma
  // regla pura que está probada en board.test.ts.
  function canDropOn(column: BoardColumnId): boolean {
    return draggingTask !== null && getTaskMove(draggingTask, column, today) !== null
  }

  return (
    // Móvil/tablet: columnas en fila con desplazamiento horizontal "imantado"
    // (snap). Escritorio (xl): las 5 columnas en una rejilla, todas visibles,
    // para poder arrastrar a cualquiera sin tener que desplazarse.
    <div className="flex items-start gap-4 overflow-x-auto snap-x snap-mandatory pb-4 -mx-4 px-4 md:mx-0 md:px-0 xl:grid xl:grid-cols-5 xl:items-stretch xl:gap-3 xl:overflow-visible">
      {BOARD_COLUMNS.map((column) => {
        const columnTasks = columns[column.id]
        const droppable = canDropOn(column.id)
        const isOver = overColumn === column.id && droppable
        // Mientras se arrastra, las columnas que NO aceptan la tarjeta se
        // atenúan: el usuario ve de antemano dónde puede soltar (prevención de errores).
        const dimmed = draggingTask !== null && !droppable

        return (
          <section
            key={column.id}
            aria-labelledby={`column-${column.id}`}
            onDragOver={(e) => {
              if (!droppable) return
              e.preventDefault()
              e.dataTransfer.dropEffect = 'move'
              if (overColumn !== column.id) setOverColumn(column.id)
            }}
            onDragLeave={(e) => {
              // dragleave también salta al pasar sobre un HIJO de la columna;
              // solo limpiamos si el ratón salió de verdad de la columna.
              if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOverColumn(null)
            }}
            onDrop={(e) => {
              e.preventDefault()
              if (draggingTask && droppable) onMove(draggingTask, column.id)
              resetDrag()
            }}
            // Columna PLANA: sin fondo ni borde. Las columnas se distinguen solo
            // por el espacio entre ellas y su título (Gestalt: proximidad), así
            // las únicas "tarjetas" de la pantalla son las tareas.
            className={`snap-start shrink-0 w-[82vw] sm:w-72 xl:w-auto xl:min-w-0 flex flex-col transition-opacity duration-200 ${
              dimmed ? 'opacity-40' : ''
            }`}
          >
            <header className="flex items-center justify-between gap-2 px-1 pb-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className={`w-2 h-2 rounded-full ${column.dotClass}`} />
                  <h3 id={`column-${column.id}`} className="text-sm font-semibold text-white">
                    {column.title}
                  </h3>
                  <span className="font-mono text-xs text-slate-500" aria-label={`${columnTasks.length} tareas`}>
                    {columnTasks.length}
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] text-slate-500 truncate">{column.hint}</p>
              </div>
              {column.canAdd && (
                <button
                  type="button"
                  onClick={() => onAdd(column.id)}
                  className="p-1.5 rounded-full text-slate-400 hover:text-cyan-300 hover:bg-white/[0.08] transition-colors"
                  title={`Añadir tarea en ${column.title}`}
                  aria-label={`Añadir tarea en ${column.title}`}
                >
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.25}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
                  </svg>
                </button>
              )}
            </header>

            {/* La zona de soltar solo se marca MIENTRAS se arrastra: contorno
                discontinuo en las columnas válidas y tinte al pasar por encima. */}
            <ul
              className={`flex-1 space-y-2 min-h-[12rem] rounded-2xl outline-dashed outline-1 -outline-offset-1 transition-all ${
                isOver
                  ? 'outline-cyan-400/60 bg-cyan-500/[0.05] p-2'
                  : droppable
                    ? 'outline-white/15 p-2'
                    : 'outline-transparent'
              }`}
            >
              {columnTasks.map((task) => (
                <TaskItem
                  key={task.id}
                  task={task}
                  subjects={subjects}
                  onToggle={onToggle}
                  onEdit={onEdit}
                  onDelete={onDelete}
                  onOpen={onOpen}
                  compact
                  onDragStart={handleDragStart}
                  onDragEnd={resetDrag}
                  isDragging={task.id === draggingId}
                />
              ))}

              {columnTasks.length === 0 && (
                <li className={`px-1 py-3 text-xs transition-colors ${isOver ? 'text-cyan-300' : 'text-slate-500'}`}>
                  {droppable ? 'Suelta aquí' : EMPTY_MESSAGES[column.id]}
                </li>
              )}
            </ul>
          </section>
        )
      })}
    </div>
  )
}
