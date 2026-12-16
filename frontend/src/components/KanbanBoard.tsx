import { useCallback, useEffect, useRef, useState } from 'react'
import type { DragEvent } from 'react'
import type { Subject, Task } from '../types'
import { BOARD_COLUMNS, getTaskMove, groupTasksByColumn } from '../utils/board'
import type { BoardColumnId } from '../utils/board'
import { TaskItem } from './TaskItem'
import { PENDING } from '../api/pendingBackend'
import { Icon } from './Icon'
import { iconButtonClass } from './ui'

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
  nowTime: string // 'HH:MM': una tarea de hoy con hora ya pasada está vencida
  onToggle: (id: string) => void
  onEdit: (task: Task) => void
  onDelete: (id: string) => void
  onOpen: (task: Task) => void
  onMove: (task: Task, column: BoardColumnId) => void
  onAdd: (column: BoardColumnId) => void
}

// Cuántas tarjetas se ven antes de «Mostrar N más» (Figma 02 muestra 3 en «Próximas»).
const VISIBLE_LIMIT = 3

const EMPTY_MESSAGES: Record<BoardColumnId, string> = {
  overdue: 'Nada vencido. ¡Bien!',
  today: 'Nada para hoy.',
  upcoming: 'Sin entregas próximas.',
  noDate: 'Todas tus tareas tienen fecha.',
  completed: 'Arrastra aquí lo que termines.',
}

export function KanbanBoard({ tasks, subjects, today, nowTime, onToggle, onEdit, onDelete, onOpen, onMove, onAdd }: KanbanBoardProps) {
  // Estado LOCAL del tablero: solo le importa a este componente, por eso vive
  // aquí y no en App. `string | null`: id de la tarea arrastrada o nada.
  const [draggingId, setDraggingId] = useState<string | null>(null)
  const [overColumn, setOverColumn] = useState<BoardColumnId | null>(null)
  // Columnas desplegadas con «Mostrar N más».
  const [expanded, setExpanded] = useState<Set<BoardColumnId>>(new Set())

  // Carrusel horizontal (Figma 02): las columnas tienen ancho fijo y el tablero
  // se desplaza de lado. `scroller` apunta al contenedor que se desplaza (ref =
  // acceso directo al elemento del DOM); `edges` dice si hay más columnas a
  // cada lado para habilitar o apagar las flechas.
  const scroller = useRef<HTMLDivElement>(null)
  const [edges, setEdges] = useState({ start: true, end: true })

  const updateEdges = useCallback(() => {
    const el = scroller.current
    if (!el) return
    setEdges({ start: el.scrollLeft <= 1, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 1 })
  }, [])

  useEffect(() => {
    updateEdges()
    window.addEventListener('resize', updateEdges)
    return () => window.removeEventListener('resize', updateEdges)
  }, [updateEdges, tasks])

  // Autodesplazamiento al arrastrar: si la tarjeta se acerca al borde izquierdo o derecho
  // del carrusel, este se mueve solo (más rápido cuanto más cerca del borde) para poder
  // soltarla en una columna lejana (p. ej. de «Vencidas» a «Sin fecha» o «Completadas»).
  // `dragX` guarda la posición horizontal del puntero (la actualiza `onDragOver`) y un
  // bucle de `requestAnimationFrame` (se ejecuta antes de cada repintado) mueve el scroll.
  const dragX = useRef<number | null>(null)
  useEffect(() => {
    if (draggingId === null) return
    const ZONE = 96 // px desde el borde donde empieza a moverse
    let frame = 0
    function tick() {
      const el = scroller.current
      const x = dragX.current
      if (el && x !== null) {
        const box = el.getBoundingClientRect()
        const intoLeft = box.left + ZONE - x
        const intoRight = x - (box.right - ZONE)
        if (intoLeft > 0) el.scrollLeft -= 4 + Math.min(1, intoLeft / ZONE) * 16
        else if (intoRight > 0) el.scrollLeft += 4 + Math.min(1, intoRight / ZONE) * 16
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(frame)
      dragX.current = null
    }
  }, [draggingId])

  function scrollByColumns(direction: 1 | -1) {
    const el = scroller.current
    if (!el) return
    // Una columna (300 px) más el hueco de 12 px.
    el.scrollBy({ left: direction * 312, behavior: 'smooth' })
  }

  const columns = groupTasksByColumn(tasks, today, nowTime)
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
    return draggingTask !== null && getTaskMove(draggingTask, column, today, nowTime) !== null
  }

  return (
    <div>
    <div ref={scroller} onScroll={updateEdges} onDragOver={(e) => (dragX.current = e.clientX)}
      // El «imán» (snap) devolvería el carrusel a la columna más cercana en cada paso del
      // autodesplazamiento: se apaga mientras se arrastra.
      // El tablero NO termina en el margen de 32 px de la página: llega al borde de la ventana
      // (`md:-mr-8`) y un separador final deja esos 32 px tras la última columna, para que
      // «Completadas» se vea entera al desplazarse hasta el final (punto 4 de la v0.5).
      className={`flex items-stretch gap-3 overflow-x-auto pb-3 -mx-4 px-4 md:ml-0 md:pl-0 md:-mr-8 md:pr-0 ${draggingId === null ? 'snap-x snap-mandatory' : ''}`}>
      {BOARD_COLUMNS.map((column) => {
        const columnTasks = columns[column.id]
        // Si se arrastra algo, se ven todas: así se puede soltar en cualquier punto.
        const showAll = expanded.has(column.id) || draggingTask !== null
        const shownTasks = showAll ? columnTasks : columnTasks.slice(0, VISIBLE_LIMIT)
        const hiddenCount = columnTasks.length - shownTasks.length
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
            // Columna como panel (Figma 02): fondo `bg-column`, esquinas redondeadas y
            // ancho fijo de 300 px; el tablero entero es el carrusel que se desplaza.
            className={`snap-start shrink-0 w-[82vw] sm:w-[300px] flex flex-col rounded-xl bg-bg-column p-3 transition-opacity duration-200 ${
              dimmed ? 'opacity-40' : ''
            }`}
          >
            <header className="flex items-center justify-between gap-2 px-1 pb-3">
              <div className="flex min-w-0 items-center gap-2" title={column.hint}>
                <span className={`size-2 rounded-full ${column.dotClass}`} />
                <h3 id={`column-${column.id}`} className="sf-section text-label-strong text-text-primary">
                  {column.title}
                </h3>
                <span className="text-count text-text-muted" aria-label={`${columnTasks.length} tareas`}>
                  {columnTasks.length}
                </span>
              </div>
            </header>

            {/* «Añadir tarea» va ARRIBA, justo bajo la cabecera (punto 4b de la v0.5): así se ve
                siempre, con la columna vacía o con muchas tarjetas, sin desplazar. Solo en las
                columnas donde una tarea nueva tiene sentido (Hoy, Próximas y Sin fecha). */}
            {column.canAdd && (
              <button
                type="button"
                onClick={() => onAdd(column.id)}
                className="mb-2 flex min-h-11 w-full items-center gap-2 rounded-md px-2 py-2 text-left text-label-small text-text-secondary transition-colors hover:bg-bg-surface-hover hover:text-text-primary md:min-h-0"
              >
                <Icon name="plus" />
                Añadir tarea
              </button>
            )}

            {/* La zona de soltar solo se marca MIENTRAS se arrastra: contorno
                discontinuo en las columnas válidas y tinte al pasar por encima. */}
            <ul
              className={`flex-1 space-y-2 min-h-48 rounded-lg outline-dashed outline-1 -outline-offset-1 transition-colors ${
                isOver ? 'outline-accent-default bg-accent-soft p-2' : droppable ? 'outline-border-strong p-2' : 'outline-transparent'
              }`}
            >
              {shownTasks.map((task) => (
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
                <li className={`px-1 py-3 text-body-small ${isOver ? 'text-accent-text' : 'text-text-muted'}`}>
                  {droppable ? 'Suelta aquí' : EMPTY_MESSAGES[column.id]}
                </li>
              )}
            </ul>

            {/* Nota de «Completadas» (Figma 02): solo cuando el backend de verdad las borre a las 24 h. */}
            {column.id === 'completed' && !PENDING.completedAutoDelete && (
              <p className="mt-2 px-2 text-badge text-text-muted">Las tareas completadas se borran solas 24 horas después de completarse.</p>
            )}

            {/* Pie de columna (Figma 02): «Mostrar N más». */}
            {hiddenCount > 0 && (
              <button
                type="button"
                onClick={() => setExpanded((prev) => new Set(prev).add(column.id))}
                className="mt-2 flex min-h-11 md:min-h-0 items-center gap-2 rounded-md px-2 py-2 text-label-small text-text-secondary hover:bg-bg-surface-hover"
              >
                <Icon name="chevronDown" />
                Mostrar {hiddenCount} más
              </button>
            )}
            {showAll && expanded.has(column.id) && columnTasks.length > VISIBLE_LIMIT && (
              <button
                type="button"
                onClick={() =>
                  setExpanded((prev) => {
                    const next = new Set(prev)
                    next.delete(column.id)
                    return next
                  })
                }
                className="mt-2 flex min-h-11 md:min-h-0 items-center gap-2 rounded-md px-2 py-2 text-label-small text-text-secondary hover:bg-bg-surface-hover"
              >
                <Icon name="chevronUp" />
                Mostrar menos
              </button>
            )}
          </section>
        )
      })}
      {/* Separador final: da los 32 px de margen tras la última columna al llegar al final del
          desplazamiento. Se hace con un elemento y no con `padding-inline-end`, que algunos
          navegadores ignoran dentro de un contenedor con `overflow`. */}
      <div className="hidden w-8 shrink-0 md:block" aria-hidden="true" />
    </div>
      {/* Flechas del carrusel (Figma 02): desplazan una columna por clic. */}
      <div className="flex items-center justify-end gap-1 pt-1">
        <button type="button" onClick={() => scrollByColumns(-1)} disabled={edges.start} className={iconButtonClass} aria-label="Columnas anteriores" title="Columnas anteriores">
          <Icon name="chevronRight" className="size-4 rotate-180" />
        </button>
        <button type="button" onClick={() => scrollByColumns(1)} disabled={edges.end} className={iconButtonClass} aria-label="Columnas siguientes" title="Columnas siguientes">
          <Icon name="chevronRight" className="size-4" />
        </button>
      </div>
    </div>
  )
}
