// =============================================================================
// types/index.ts — Modelos de datos y DTOs (Data Transfer Objects)
// =============================================================================

export type Priority = 'low' | 'medium' | 'high'

export const VALID_PRIORITIES: Priority[] = ['low', 'medium', 'high']

// Entidad: Materia / Etiqueta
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

// DTOs para Tareas
export interface CreateTaskDTO {
  title: string
  description?: string
  subjectId: string
  priority?: Priority
  dueDate?: string | null
}

export interface UpdateTaskDTO {
  title?: string
  description?: string
  subjectId?: string
  priority?: Priority
  dueDate?: string | null
  completed?: boolean
}

export interface TaskFilters {
  subjectId?: string
  completed?: boolean
  priority?: Priority
}

// DTOs para Materias / Etiquetas
export interface CreateSubjectDTO {
  name: string
  color?: string
}

export interface UpdateSubjectDTO {
  name?: string
  color?: string
}

// DTO para mover TODAS las tareas de una materia a otra (paso previo para
// poder borrar una materia que tiene tareas).
export interface ReassignSubjectDTO {
  fromSubjectId: string
  toSubjectId: string
}
