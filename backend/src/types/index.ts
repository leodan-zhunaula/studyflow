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
  // null = «Sin materia» (v0.4): la materia es opcional.
  subjectId: string | null
  priority: Priority
  // Día de entrega 'AAAA-MM-DD' (null = sin fecha).
  dueDate: string | null
  // Hora de entrega 'HH:MM' (null = sin hora: vence al FINAL del día). Solo
  // puede tener valor si hay dueDate; lo garantizan el servicio y un CHECK.
  dueTime: string | null
  completed: boolean
  // `source` y `externalUid` van juntos: 'manual' => externalUid null;
  // 'moodle' => externalUid = UID del evento iCal (único, evita duplicados).
  source: TaskSource
  externalUid: string | null
  // Archivo de revisión (solo tareas de Moodle). archivedAt: cuándo se archivó
  // por dejar de venir en el calendario (null = no archivada). confirmedAt:
  // cuándo la confirmaste; una tarea confirmada ya no se archiva por faltar.
  archivedAt: string | null
  confirmedAt: string | null
  createdAt: string
  updatedAt: string
}

// Tarea archivada tal como la devuelve GET /api/tasks/archived: con el plazo
// de revisión ya calculado por el backend (que es quien tiene el reloj).
export interface ArchivedTask extends Task {
  archivedAt: string
  // Cuándo termina la revisión (archivedAt + 2 días).
  deletableAt: string
  // true cuando ya pasó el plazo: la app la muestra "lista para borrar".
  readyToDelete: boolean
}

// DTOs para Tareas
// v0.4: solo `title` es obligatorio. subjectId null, '' o ausente = «Sin materia».
export interface CreateTaskDTO {
  title: string
  description?: string
  subjectId?: string | null
  priority?: Priority
  dueDate?: string | null
  dueTime?: string | null
}

export interface UpdateTaskDTO {
  title?: string
  description?: string
  // null o '' = quitar la materia («Sin materia»).
  subjectId?: string | null
  priority?: Priority
  // null o '' = quitar la fecha (y con ella la hora).
  dueDate?: string | null
  // null o '' = quitar la hora (la tarea vence al final del día).
  dueTime?: string | null
  completed?: boolean
}

export interface TaskFilters {
  // undefined = todas; null = solo las «Sin materia»; un id = las de esa materia.
  subjectId?: string | null
  completed?: boolean
  priority?: Priority
  // undefined = todas; false = solo las NO archivadas; true = solo las archivadas.
  archived?: boolean
  source?: TaskSource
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

// Qué hacer con las tareas al borrar una materia (DELETE /api/subjects/:id).
// - sin opción: si tiene tareas, 409 (nada cambia; la app muestra la ventana).
// - 'unassign': sus tareas quedan «Sin materia» y la materia se borra.
// - 'merge': sus tareas pasan a `intoSubjectId` y la materia se borra.
export type DeleteSubjectOptions =
  | { tasks?: undefined }
  | { tasks: 'unassign' }
  | { tasks: 'merge'; intoSubjectId: string }
