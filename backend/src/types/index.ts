// =============================================================================
// types/index.ts — Modelos de datos y DTOs (Data Transfer Objects)
// =============================================================================

export type Priority = 'low' | 'medium' | 'high'

export const VALID_PRIORITIES: Priority[] = ['low', 'medium', 'high']

// Color de una materia: guardamos una CLAVE ('blue'), no clases de Tailwind.
// Cómo se pinta cada clave es cosa del frontend (utils/subjectPresets.ts);
// así la base de datos no depende de la librería de estilos.
export type SubjectColor = 'blue' | 'cyan' | 'indigo' | 'emerald' | 'purple' | 'rose' | 'amber' | 'sky'

export const VALID_SUBJECT_COLORS: SubjectColor[] = [
  'blue',
  'cyan',
  'indigo',
  'emerald',
  'purple',
  'rose',
  'amber',
  'sky',
]

// Entidad: Materia / Etiqueta
export interface Subject {
  id: string
  name: string
  color: SubjectColor
}

// De dónde viene una tarea: la creó el usuario a mano o se importó del
// calendario de Moodle. Coincide con el CHECK de la columna `tasks.source`.
export type TaskSource = 'manual' | 'moodle'

// Entidad: Tarea
export interface Task {
  id: string
  title: string
  description: string
  subjectId: string
  priority: Priority
  dueDate: string | null
  completed: boolean
  // `source` y `externalUid` van juntos: 'manual' => externalUid null;
  // 'moodle' => externalUid = UID del evento iCal (único, evita duplicados).
  source: TaskSource
  externalUid: string | null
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
  color?: SubjectColor
}

export interface UpdateSubjectDTO {
  name?: string
  color?: SubjectColor
}

// DTO para mover TODAS las tareas de una materia a otra (paso previo para
// poder borrar una materia que tiene tareas).
export interface ReassignSubjectDTO {
  fromSubjectId: string
  toSubjectId: string
}
