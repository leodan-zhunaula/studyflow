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

// -----------------------------------------------------------------------------
// Ajustes de la cuenta (Settings) — API_CONTRACT.md § 2.4
// -----------------------------------------------------------------------------

export type MissingTaskMode = 'keep' | 'autoDelete'
export const VALID_MISSING_TASK_MODES: MissingTaskMode[] = ['keep', 'autoDelete']

export type TimeFormat = '24h' | '12h'
export const VALID_TIME_FORMATS: TimeFormat[] = ['24h', '12h']

export type WeekStartsOn = 'monday' | 'sunday'
export const VALID_WEEK_STARTS_ON: WeekStartsOn[] = ['monday', 'sunday']

export type NotificationChannel = 'inApp' | 'inAndOut'
export const VALID_NOTIFICATION_CHANNELS: NotificationChannel[] = ['inApp', 'inAndOut']

export type ReminderDelivery =
  | { mode: 'fixedTime'; time: string }
  | { mode: 'window'; from: string; to: string }

export interface Settings {
  syncOnOpen: boolean
  missingTaskMode: MissingTaskMode
  autoDeleteDays: number | null
  autoPriority: boolean
  defaultPriority: Priority
  timeFormat: TimeFormat
  timezone: string
  weekStartsOn: WeekStartsOn
  university: string
  notificationChannel: NotificationChannel
  reminderOffsets: number[]
  reminderDelivery: ReminderDelivery
  overdueDailyAlert: boolean
  syncAlerts: boolean
}

export type UpdateSettingsDTO = Partial<Settings>

export const DEFAULT_SETTINGS: Settings = {
  syncOnOpen: true,
  missingTaskMode: 'keep',
  autoDeleteDays: null,
  autoPriority: false,
  defaultPriority: 'medium',
  timeFormat: '24h',
  timezone: 'America/Guayaquil',
  weekStartsOn: 'monday',
  university: '',
  notificationChannel: 'inApp',
  reminderOffsets: [1440, 60],
  reminderDelivery: { mode: 'fixedTime', time: '20:00' },
  overdueDailyAlert: true,
  syncAlerts: true,
}

// -----------------------------------------------------------------------------
// Conexión con Moodle (MoodleConnection) — API_CONTRACT.md § 2.5
// -----------------------------------------------------------------------------

export interface SyncSummary {
  processed: number
  created: number
  updated: number
  skipped: number
  dismissed: number
  archived: number
  restored: number
  incomplete: number
  subjectsCreated: number
}

export interface MoodleReviewCounts {
  missing: number
  duplicate: number
  changed: number
  subject: number
}

export interface MoodleLastError {
  message: string
  at: string
}

export interface MoodleConnection {
  configured: boolean
  domain: string | null
  lastSyncAt: string | null
  lastSyncEvents: number | null
  lastError: MoodleLastError | null
  lastSyncSummary: SyncSummary | null
  reviewCount: number
  reviewCounts: MoodleReviewCounts
}
