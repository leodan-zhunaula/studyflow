// =============================================================================
// utils/calendar.ts — la lógica del calendario, separada de cómo se dibuja
// =============================================================================
// Todo lo de aquí son FUNCIONES PURAS: con la misma entrada devuelven siempre
// la misma salida y no tocan nada de fuera (ni React, ni la API, ni la fecha
// actual). Por eso se pueden probar con tests sencillos (calendar.test.ts) y
// las comparten la vista de calendario y el mini calendario de la barra lateral.
// -----------------------------------------------------------------------------

import type { Task } from '../types'
import { toDateKey } from './date'

// Una celda del calendario.
export interface CalendarDay {
  key: string // 'AAAA-MM-DD'
  day: number // número que se pinta (1-31)
  inMonth: boolean // false = día de relleno del mes anterior o siguiente
}

// Semana empezando en lunes, como se usa en Ecuador y España.
export const WEEKDAY_LABELS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']

// Devuelve SIEMPRE 42 celdas (6 semanas × 7 días). Con un número fijo de filas
// el calendario no "salta" de altura al cambiar de mes (consistencia visual).
// `month` va de 0 (enero) a 11 (diciembre), igual que en `Date`.
export function buildMonthGrid(year: number, month: number): CalendarDay[] {
  // getDay() devuelve 0 = domingo … 6 = sábado. Con (+6) % 7 lo convertimos a
  // 0 = lunes … 6 = domingo: cuántos días de relleno van antes del día 1.
  const offset = (new Date(year, month, 1).getDay() + 6) % 7

  const days: CalendarDay[] = []
  for (let i = 0; i < 42; i++) {
    // `new Date(2026, 9, -2)` es válido: Date lo convierte en un día de
    // septiembre. Así obtenemos el relleno sin cálculos manuales.
    const date = new Date(year, month, 1 - offset + i)
    days.push({ key: toDateKey(date), day: date.getDate(), inMonth: date.getMonth() === month })
  }
  return days
}

// Agrupa las tareas por su fecha límite: { '2026-10-25': [tarea, tarea], ... }.
// `Record<string, Task[]>` es un objeto cuyas claves son textos y cuyos valores
// son listas de tareas. Las tareas sin fecha no aparecen en el calendario.
export function groupTasksByDate(tasks: Task[]): Record<string, Task[]> {
  const groups: Record<string, Task[]> = {}
  for (const task of tasks) {
    if (!task.dueDate) continue
    // `??=` asigna solo si todavía no existe: crea la lista la primera vez.
    groups[task.dueDate] ??= []
    groups[task.dueDate].push(task)
  }
  return groups
}

// "Octubre 2026"
export function formatMonthTitle(year: number, month: number): string {
  const text = new Date(year, month, 1).toLocaleDateString('es-ES', { month: 'long', year: 'numeric' })
  // toLocaleDateString da "octubre de 2026": quitamos el "de" y ponemos mayúscula.
  const clean = text.replace(' de ', ' ')
  return clean.charAt(0).toUpperCase() + clean.slice(1)
}
