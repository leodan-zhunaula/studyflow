// =============================================================================
// utils/board.ts — reglas del tablero Kanban
// =============================================================================
// Un tablero Kanban organiza el trabajo en COLUMNAS por estado. Nuestras tareas
// no tienen un campo "estado" en la API (solo `completed` y `dueDate`), así
// que las columnas se DERIVAN de esos datos: no hace falta cambiar el backend.
//
//   Vencidas │ Hoy │ Próximas │ Sin fecha │ Completadas
//
// Al arrastrar una tarjeta a otra columna, `getTaskMove` traduce ese gesto a
// cambios concretos de la tarea (marcarla hecha, cambiar su fecha...).
// Son funciones puras con `today` como parámetro para poder probarlas con
// cualquier fecha (board.test.ts).
// -----------------------------------------------------------------------------

import type { Task } from '../types'
import { addDays } from './date'

export type BoardColumnId = 'overdue' | 'today' | 'upcoming' | 'noDate' | 'completed'

export interface BoardColumn {
  id: BoardColumnId
  title: string
  hint: string // texto de ayuda: qué significa la columna
  // ¿Se pueden soltar tarjetas aquí? "Vencidas" no: nadie quiere VOLVER una
  // tarea vencida a propósito (prevención de errores).
  acceptsDrop: boolean
  // ¿Muestra el botón "+ Añadir"? Si lo tiene, la tarea nace con esta fecha.
  canAdd: boolean
  // Clases completas (Tailwind no detecta clases armadas con texto dinámico).
  dotClass: string
  accentClass: string // borde superior de la columna
}

export const BOARD_COLUMNS: BoardColumn[] = [
  {
    id: 'overdue',
    title: 'Vencidas',
    hint: 'Pasaron su fecha límite',
    acceptsDrop: false,
    canAdd: false,
    dotClass: 'bg-rose-400 shadow-[0_0_8px_rgba(251,113,133,0.7)]',
    accentClass: 'border-t-rose-400/60',
  },
  {
    id: 'today',
    title: 'Hoy',
    hint: 'Vencen hoy',
    acceptsDrop: true,
    canAdd: true,
    dotClass: 'bg-cyan-400 shadow-[0_0_8px_rgba(34,211,238,0.7)]',
    accentClass: 'border-t-cyan-400/60',
  },
  {
    id: 'upcoming',
    title: 'Próximas',
    hint: 'Con fecha a partir de mañana',
    acceptsDrop: true,
    canAdd: true,
    dotClass: 'bg-indigo-400 shadow-[0_0_8px_rgba(129,140,248,0.7)]',
    accentClass: 'border-t-indigo-400/60',
  },
  {
    id: 'noDate',
    title: 'Sin fecha',
    hint: 'Pendientes sin fecha límite',
    acceptsDrop: true,
    canAdd: true,
    dotClass: 'bg-slate-400',
    accentClass: 'border-t-slate-400/50',
  },
  {
    id: 'completed',
    title: 'Completadas',
    hint: 'Ya están hechas',
    acceptsDrop: true,
    canAdd: false,
    dotClass: 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.7)]',
    accentClass: 'border-t-emerald-400/60',
  },
]

// ¿En qué columna cae una tarea? El orden de los `if` importa: una tarea
// completada va a "Completadas" aunque su fecha ya haya pasado.
export function getColumnId(task: Task, today: string): BoardColumnId {
  if (task.completed) return 'completed'
  if (!task.dueDate) return 'noDate'
  if (task.dueDate < today) return 'overdue'
  if (task.dueDate === today) return 'today'
  return 'upcoming'
}

// Reparte las tareas en sus columnas conservando el orden recibido (así la
// ordenación elegida por el usuario se respeta dentro de cada columna).
export function groupTasksByColumn(tasks: Task[], today: string): Record<BoardColumnId, Task[]> {
  const groups: Record<BoardColumnId, Task[]> = {
    overdue: [],
    today: [],
    upcoming: [],
    noDate: [],
    completed: [],
  }
  for (const task of tasks) {
    groups[getColumnId(task, today)].push(task)
  }
  return groups
}

// Qué hay que cambiar en una tarea al soltarla en otra columna.
// - toggle: invertir `completed` (PATCH /toggle).
// - dueDate: nueva fecha (PUT). `undefined` = no tocar la fecha.
export interface TaskMove {
  toggle: boolean
  dueDate?: string | null
}

// Devuelve null si el movimiento no hace nada o no está permitido.
export function getTaskMove(task: Task, target: BoardColumnId, today: string): TaskMove | null {
  if (getColumnId(task, today) === target) return null

  switch (target) {
    case 'overdue':
      return null
    case 'completed':
      return { toggle: true }
    case 'today':
      // Si venía de "Completadas", además hay que reabrirla.
      return { toggle: task.completed, dueDate: today }
    case 'noDate':
      return { toggle: task.completed, dueDate: null }
    case 'upcoming': {
      // Si ya tenía una fecha futura (p. ej. estaba completada), la conservamos;
      // si no, la programamos para mañana, la opción más cercana posible.
      const hasFutureDate = task.dueDate !== null && task.dueDate > today
      return hasFutureDate ? { toggle: task.completed } : { toggle: task.completed, dueDate: addDays(today, 1) }
    }
  }
}

// Fecha con la que nace una tarea creada desde el "+" de una columna.
export function getDefaultDueDate(column: BoardColumnId, today: string): string | null {
  if (column === 'today') return today
  if (column === 'upcoming') return addDays(today, 1)
  return null
}
