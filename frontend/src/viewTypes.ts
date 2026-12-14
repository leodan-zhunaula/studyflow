// =============================================================================
// viewTypes.ts — tipos del ESTADO DE LA INTERFAZ (no de los datos de la API)
// =============================================================================
// Separamos dos preguntas que antes iban mezcladas en un solo `ViewType`:
//   1. ¿QUÉ tareas veo?   → Scope (todas, una materia o una prioridad)
//   2. ¿CÓMO las veo?     → DisplayMode (tablero, calendario o lista)
// Así cualquier filtro funciona con cualquier vista, y la barra lateral solo
// filtra mientras la cabecera solo cambia la forma de mostrar.
// -----------------------------------------------------------------------------

import type { Priority } from './types'

// CÓMO se ven las tareas dentro de la sección «Tareas». Las otras secciones de la app
// (Moodle, Configuración) viven en el menú lateral: ver `AppSection` en Sidebar.tsx.
export type DisplayMode = 'board' | 'calendar' | 'list'

// "Unión discriminada": todas las variantes comparten la propiedad `type`, y
// según su valor TypeScript sabe qué otras propiedades existen. Dentro de
// `if (scope.type === 'subject')` puedes usar `scope.id` sin errores, porque
// TypeScript ya sabe que estás en esa variante.
export type Scope =
  | { type: 'all' }
  | { type: 'subject'; id: string }
  | { type: 'noSubject' } // «Sin materia» (subjectId === null)

// Pestañas de la vista Lista (equivalen a las columnas del tablero).
export type ListFilter = 'pending' | 'today' | 'upcoming' | 'overdue' | 'completed'

export type SortOption = 'dueDate' | 'priority' | 'createdAt' | 'title'

// Mes visible en el calendario. `month` va de 0 a 11, como en `Date`.
export interface MonthCursor {
  year: number
  month: number
}

export const PRIORITY_LABELS: Record<Priority, string> = { high: 'Alta', medium: 'Media', low: 'Baja' }
