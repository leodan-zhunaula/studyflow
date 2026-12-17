import { request, type ApiResult } from './client'

// =============================================================================
// api/stats.ts — estadística histórica (contrato § 3, CP-011)
// =============================================================================
// GET /api/stats → `{ completedTotal, open }`.
//   completedTotal  contador histórico: sube al completar, NO baja al borrar la tarea (a mano ni por el
//                   borrado automático de las 24 h); solo baja si se desmarca «completada».
//   open            tareas sin completar que existen ahora.
// Solo hace la petición: el cálculo del porcentaje está en utils/home.ts y el estado en hooks/useStats.ts.
// -----------------------------------------------------------------------------

export interface TaskStats {
  completedTotal: number
  open: number
}

export function getStats(): Promise<ApiResult<TaskStats>> {
  return request<TaskStats>('/stats')
}
