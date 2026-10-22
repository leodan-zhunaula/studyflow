// =============================================================================
// types/index.ts — Modelos de datos y DTOs (Data Transfer Objects)
// =============================================================================
// ¿QUÉ ES ESTO?
// Aquí definimos los "contratos" de los datos que maneja el servidor.
// Un backend profesional separa dos cosas:
// 1. Las ENTIDADES del dominio (cómo vive el dato en el sistema: Task, Subject).
// 2. Los DTOs (Data Transfer Objects): la forma que tienen los datos cuando
//    un cliente (el frontend) nos los envía a través de una petición HTTP.
// -----------------------------------------------------------------------------

export type Priority = 'low' | 'medium' | 'high'

// Lista con los mismos valores para validar en tiempo de ejecución (los tipos
// no existen al ejecutar; esta constante sí).
export const VALID_PRIORITIES: Priority[] = ['low', 'medium', 'high']

// Entidad: Materia
export interface Subject {
  id: string
  name: string
  color: string
}

// Entidad: Tarea
export interface Task {
  id: string
  title: string
  description: string
  subjectId: string
  priority: Priority
  dueDate: string | null
  completed: boolean
  createdAt: string
  updatedAt: string
}

// -----------------------------------------------------------------------------
// DTOs (Data Transfer Objects)
// -----------------------------------------------------------------------------
// ¿Por qué no usamos la interfaz `Task` directamente para recibir datos?
// Porque el cliente NO debe enviar `id`, `createdAt`, ni `updatedAt`; esos campos
// los genera el servidor de forma segura. Si aceptáramos el objeto `Task` entero,
// un usuario malintencionado podría falsificar el id o las fechas.
// -----------------------------------------------------------------------------

// Datos que el cliente DEBE o PUEDE enviar al CREAR una tarea
export interface CreateTaskDTO {
  title: string
  description?: string
  subjectId: string
  priority?: Priority // Opcional: si no viene, el backend asignará 'medium'
  dueDate?: string | null
}

// Datos que el cliente PUEDE enviar al ACTUALIZAR una tarea
// En una actualización (PUT o PATCH), los campos son opcionales porque tal vez
// el usuario solo quiere cambiar el título o marcarla como completada.
export interface UpdateTaskDTO {
  title?: string
  description?: string
  subjectId?: string
  priority?: Priority
  dueDate?: string | null
  completed?: boolean
}

// Filtros opcionales que pueden llegar por URL query params:
// Ej: GET /api/tasks?subjectId=web&completed=false
export interface TaskFilters {
  subjectId?: string
  completed?: boolean
  priority?: Priority
}
