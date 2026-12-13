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
import { addDays, isPastDue } from './date'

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
}

export const BOARD_COLUMNS: BoardColumn[] = [
  {
    id: 'overdue',
    title: 'Vencidas',
    hint: 'Pasaron su fecha límite',
    acceptsDrop: false,
    canAdd: false,
    dotClass: 'bg-status-danger',
  },
  {
    id: 'today',
    title: 'Hoy',
    hint: 'Vencen hoy',
    acceptsDrop: true,
    canAdd: true,
    dotClass: 'bg-accent-default',
  },
  {
    id: 'upcoming',
    title: 'Próximas',
    hint: 'Con fecha a partir de mañana',
    acceptsDrop: true,
    canAdd: true,
    dotClass: 'bg-status-info',
  },
  {
    id: 'noDate',
    title: 'Sin fecha',
    hint: 'Pendientes sin fecha límite',
    acceptsDrop: true,
    canAdd: true,
    dotClass: 'bg-text-muted',
  },
  {
    id: 'completed',
    title: 'Completadas',
    hint: 'Ya están hechas',
    acceptsDrop: true,
    canAdd: false,
    dotClass: 'bg-status-success',
  },
]

// ¿En qué columna cae una tarea? El orden de los `if` importa: una tarea
// completada va a "Completadas" aunque su fecha ya haya pasado.
// `nowTime` ('HH:MM') hace falta porque una tarea de hoy con hora ya pasada
// está vencida; una de hoy SIN hora vence al final del día y sigue en «Hoy».
export function getColumnId(task: Task, today: string, nowTime: string): BoardColumnId {
  if (task.completed) return 'completed'
  if (!task.dueDate) return 'noDate'
  if (isPastDue(task.dueDate, task.dueTime, today, nowTime)) return 'overdue'
  if (task.dueDate === today) return 'today'
  return 'upcoming'
}

// Reparte las tareas en sus columnas conservando el orden recibido (así la
// ordenación elegida por el usuario se respeta dentro de cada columna).
export function groupTasksByColumn(tasks: Task[], today: string, nowTime: string): Record<BoardColumnId, Task[]> {
  const groups: Record<BoardColumnId, Task[]> = {
    overdue: [],
    today: [],
    upcoming: [],
    noDate: [],
    completed: [],
  }
  for (const task of tasks) {
    groups[getColumnId(task, today, nowTime)].push(task)
  }
  return groups
}

// Qué hay que cambiar en una tarea al soltarla en otra columna.
// - toggle: invertir `completed` (PATCH /toggle).
// - dueDate / dueTime: nuevos valores (PUT). `undefined` = no tocar ese campo.
export interface TaskMove {
  toggle: boolean
  dueDate?: string | null
  dueTime?: string | null
}

// Devuelve null si el movimiento no hace nada o no está permitido.
export function getTaskMove(task: Task, target: BoardColumnId, today: string, nowTime: string): TaskMove | null {
  if (getColumnId(task, today, nowTime) === target) return null

  switch (target) {
    case 'overdue':
      return null
    case 'completed':
      return { toggle: true }
    case 'today': {
      // Si venía de "Completadas", además hay que reabrirla. Conservamos su hora
      // salvo que ya haya pasado: entonces quedaría vencida al instante, y
      // «mover a Hoy» no debe acabar en «Vencidas». Sin hora vence a las 23:59.
      const timeAlreadyPassed = task.dueTime !== null && task.dueTime < nowTime
      return timeAlreadyPassed
        ? { toggle: task.completed, dueDate: today, dueTime: null }
        : { toggle: task.completed, dueDate: today }
    }
    case 'noDate':
      // Sin fecha tampoco puede haber hora (el backend lo exige).
      return { toggle: task.completed, dueDate: null, dueTime: null }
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
