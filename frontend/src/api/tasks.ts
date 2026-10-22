import type { Task, TaskFormValues } from '../types'
import { request } from './client'

// =============================================================================
// api/tasks.ts — una función por endpoint de /api/tasks
// =============================================================================
// Ningún componente llama a fetch directamente: todo pasa por aquí. Si mañana
// cambia una URL, se arregla en un solo sitio.
// -----------------------------------------------------------------------------

// Construye el cuerpo con SOLO los campos del contrato. ¿Por qué? Al editar,
// el formulario arranca con la Task completa, así que `values` trae también
// id, completed, createdAt... en tiempo de ejecución (TypeScript no lo impide:
// un objeto con campos DE MÁS sigue cumpliendo el tipo). Si los enviáramos,
// el backend aplicaría el `completed` viejo del formulario.
function toPayload(values: TaskFormValues): TaskFormValues {
  const { title, description, subjectId, priority, dueDate } = values
  return { title, description, subjectId, priority, dueDate }
}

// GET /api/tasks → 200 con la lista (las más recientes primero)
export function getTasks(): Promise<Task[]> {
  return request<Task[]>('/tasks')
}

// POST /api/tasks → 201 con la tarea creada. El servidor genera id,
// completed, createdAt y updatedAt.
export function createTask(values: TaskFormValues): Promise<Task> {
  return request<Task>('/tasks', {
    method: 'POST',
    // El cuerpo viaja como TEXTO: JSON.stringify convierte el objeto en texto JSON.
    body: JSON.stringify(toPayload(values)),
  })
}

// PUT /api/tasks/:id → 200 con la tarea actualizada
export function updateTask(id: string, values: TaskFormValues): Promise<Task> {
  return request<Task>(`/tasks/${id}`, {
    method: 'PUT',
    body: JSON.stringify(toPayload(values)),
  })
}

// PATCH /api/tasks/:id/toggle → 200 con la tarea ya invertida (sin cuerpo)
export function toggleTask(id: string): Promise<Task> {
  return request<Task>(`/tasks/${id}/toggle`, { method: 'PATCH' })
}

// DELETE /api/tasks/:id → 204 SIN cuerpo; 404 { error } si no existe.
//
// TODO(Leo): implementa esta función con `fetch`. Requisitos:
// 1. Petición DELETE a `${API_URL}/tasks/${id}` (importa API_URL de './client').
// 2. Si la respuesta NO es ok (`response.ok` es false), lanza el error del
//    backend: puedes reutilizar `throwApiError(response)` de './client'.
// 3. Si es ok (204), NO leas el cuerpo con response.json(): no hay cuerpo y
//    fallaría. Simplemente termina (la función devuelve Promise<void>).
// Pista: no puedes usar `request<T>` tal cual, ¿por qué? (lee su última línea)
export async function deleteTask(id: string): Promise<void> {
  throw new Error(`deleteTask(${id}) aún no está implementada (tarea de Leo).`)
}
