import type { Task, TaskFormValues } from '../types'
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
// `completed` es opcional: el backend lo acepta en el mismo PUT (así guardar el editor es UNA petición).
export function updateTask(id: string, values: TaskFormValues & { completed?: boolean; reminders?: number[] | null; reminderAt?: string | null }): Promise<ApiResult<Task>> {
  // `reminders` y `reminderAt` solo viajan si vienen (los pone api/taskReminders.ts cuando el backend ya
  // los acepta; antes irían para nada, porque los ignora).
  const extra = {
    ...(values.completed === undefined ? {} : { completed: values.completed }),
    ...(values.reminders === undefined ? {} : { reminders: values.reminders }),
    ...(values.reminderAt === undefined ? {} : { reminderAt: values.reminderAt }),
  }
  return request<Task>(`/tasks/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify({ ...toPayload(values), ...extra }),
  })
}

// PATCH /api/tasks/:id/toggle → 200 con la tarea ya invertida (sin cuerpo)
export function toggleTask(id: string): Promise<ApiResult<Task>> {
  return request<Task>(`/tasks/${encodeURIComponent(id)}/toggle`, { method: 'PATCH' })
}

// DELETE /api/tasks/:id → 204 SIN cuerpo; 404 { error } si no existe.
export function deleteTask(id: string): Promise<ApiResult<void>> {
  return requestNoContent(`/tasks/${encodeURIComponent(id)}`, { method: 'DELETE' })
}

// Las rutas del archivo de 2 días (GET /tasks/archived y POST /tasks/:id/confirm) están OBSOLETAS
// (CP-006): el frontend dejó de usarlas; «Ya no está en Moodle» se resuelve en Revisión.
