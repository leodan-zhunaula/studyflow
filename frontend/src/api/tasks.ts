import type { ArchivedTask, Task, TaskFormValues } from '../types'
import { request, requestNoContent, type ApiResult } from './client'

// =============================================================================
// api/tasks.ts — una función por endpoint de /api/tasks
// =============================================================================
// Ningún componente llama a fetch directamente: todo pasa por aquí. Si mañana
// cambia una URL, se arregla en un solo sitio.
// Todas devuelven un ApiResult: nunca lanzan, el error viene como dato.
// -----------------------------------------------------------------------------

// Construye el cuerpo con SOLO los campos del contrato. ¿Por qué? Al editar,
// el formulario arranca con la Task completa, así que `values` trae también
// id, completed, createdAt... en tiempo de ejecución (TypeScript no lo impide:
// un objeto con campos DE MÁS sigue cumpliendo el tipo). Si los enviáramos,
// el backend aplicaría el `completed` viejo del formulario.
function toPayload(values: TaskFormValues): TaskFormValues {
  const { title, description, subjectId, priority, dueDate, dueTime } = values
  // Sin fecha no puede haber hora (el backend responde 400): lo garantizamos aquí.
  return { title, description, subjectId, priority, dueDate, dueTime: dueDate ? dueTime : null }
}

// GET /api/tasks → 200 con la lista (las más recientes primero)
export function getTasks(): Promise<ApiResult<Task[]>> {
  return request<Task[]>('/tasks')
}

// GET /api/tasks/:id → 200 con la tarea. Hace falta para las tareas con un aviso
// «Ya no está en Moodle» abierto: el backend las oculta de GET /api/tasks hasta que
// se resuelve el aviso, pero este endpoint sí las devuelve.
export function getTask(id: string): Promise<ApiResult<Task>> {
  return request<Task>(`/tasks/${encodeURIComponent(id)}`)
}

// POST /api/tasks → 201 con la tarea creada. El servidor genera id,
// completed, createdAt y updatedAt.
export function createTask(values: TaskFormValues): Promise<ApiResult<Task>> {
  return request<Task>('/tasks', {
    method: 'POST',
    // El cuerpo viaja como TEXTO: JSON.stringify convierte el objeto en texto JSON.
    body: JSON.stringify(toPayload(values)),
  })
}

// PUT /api/tasks/:id → 200 con la tarea actualizada
export function updateTask(id: string, values: TaskFormValues): Promise<ApiResult<Task>> {
  return request<Task>(`/tasks/${id}`, {
    method: 'PUT',
    body: JSON.stringify(toPayload(values)),
  })
}

// PATCH /api/tasks/:id/toggle → 200 con la tarea ya invertida (sin cuerpo)
export function toggleTask(id: string): Promise<ApiResult<Task>> {
  return request<Task>(`/tasks/${id}/toggle`, { method: 'PATCH' })
}

// DELETE /api/tasks/:id → 204 SIN cuerpo; 404 { error } si no existe.
export function deleteTask(id: string): Promise<ApiResult<void>> {
  return requestNoContent(`/tasks/${id}`, { method: 'DELETE' })
}

// GET /api/tasks/archived → 200 con las tareas archivadas (no salen en getTasks).
export function getArchivedTasks(): Promise<ApiResult<ArchivedTask[]>> {
  return request<ArchivedTask[]>('/tasks/archived')
}

// POST /api/tasks/:id/confirm → 200 con la tarea fuera del archivo; 409 si no
// estaba archivada. Una tarea confirmada ya no se vuelve a archivar.
export function confirmTask(id: string): Promise<ApiResult<Task>> {
  return request<Task>(`/tasks/${id}/confirm`, { method: 'POST' })
}
