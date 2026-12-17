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
  // Código del curso de Moodle si la materia vino de allí (pantallas 25 y 27).
  // Lo pone SOLO la sincronización; el cliente no puede enviarlo.
  moodleCourseCode: string | null
}

// Regla por curso de Moodle (API_CONTRACT § 3.5, D-07): a qué materia van las
// tareas de ese curso (`assign`; subjectId null = «Sin materia») o si la materia
// se vuelve a crear al importar (`recreate`).
export type CoursePolicy = 'assign' | 'recreate'
export const VALID_COURSE_POLICIES: CoursePolicy[] = ['assign', 'recreate']
export interface MoodleCourse {
  code: string
  subjectId: string | null
  policy: CoursePolicy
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
  // Cuándo la CONSERVASTE desde Revisión («Ya no está en Moodle» → Conservar); null si nunca.
  // Sirve para el aviso «volvió a aparecer» (`keptAt`). El archivo de 2 días (v0.2) ya no existe (CP-006).
  confirmedAt: string | null
  // CP-010: antelaciones en minutos (null = ajustes generales, [] = sin recordatorio) y el instante
  // exacto del aviso (UTC). reminderAt manda sobre reminders.
  reminders: number[] | null
  reminderAt: string | null
  // CP-011: cuándo se completó (null = pendiente). A las 24 h la tarea se borra sola.
  completedAt: string | null
  // v0.4 (API_CONTRACT § 2.1). true en las importadas y vinculadas a Moodle;
  // false en las manuales y en las «Conservadas» desde Revisión (D-09).
  linkedToMoodle: boolean
  // Última vez que una sincronización cambió esta tarea (null en las manuales).
  moodleUpdatedAt: string | null
  // Enlace a la actividad en el aula virtual (propiedad URL del evento iCal).
  externalUrl: string | null
  createdAt: string
  updatedAt: string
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
  reminders?: number[] | null
  reminderAt?: string | null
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
  reminders?: number[] | null
  reminderAt?: string | null
  completed?: boolean
}

export interface TaskFilters {
  // undefined = todas; null = solo las «Sin materia»; un id = las de esa materia.
  subjectId?: string | null
  completed?: boolean
  priority?: Priority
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
  incomplete: number
  subjectsCreated: number
  // v0.4: elementos de Revisión NUEVOS de ESTA sincronización y duplicados
  // exactos descartados sin avisar. (`archived` y `restored` se retiraron: CP-006.)
  review: SyncReviewSummary
  duplicatesDiscarded: number
}

export interface MoodleReviewCounts {
  missing: number
  duplicate: number
  changed: number
  subject: number
}

export interface SyncReviewSummary extends MoodleReviewCounts {
  returned: number
}

// -----------------------------------------------------------------------------
// Revisión v0.4 (ReviewItem) — API_CONTRACT.md § 2.6
// -----------------------------------------------------------------------------

export type ReviewType = 'missing' | 'duplicate' | 'changed' | 'subject' | 'returned'
export const VALID_REVIEW_TYPES: ReviewType[] = ['missing', 'duplicate', 'changed', 'subject', 'returned']

export type ReviewChangeField = 'title' | 'description' | 'dueDate' | 'dueTime' | 'subjectId'

export interface ReviewChange {
  field: ReviewChangeField
  before: string | null
  after: string | null
}

// Los campos que Moodle mandó, guardados en el elemento para poder aplicarlos
// al resolver (p. ej. «Vincular con Moodle»). No salen por la API.
export interface ReviewMoodleFields {
  title: string
  description: string
  dueDate: string | null
  dueTime: string | null
  subjectId: string | null
  externalUrl: string | null
}

// Cómo se resolvió un elemento. Queda guardado para no volver a avisar de lo mismo.
export type ReviewResolution =
  | 'keep'
  | 'discard'
  | 'keepBoth'
  | 'keepOne'
  | 'acceptMoodle'
  | 'keepMine'
  | 'relink'
  | 'keepSeparate'
  | 'rename'
  | 'merge'
  | 'autoDeleted'
  | 'reappeared'

// Lo que sale por la API (§ 2.6).
export interface ReviewItem {
  id: string
  type: ReviewType
  taskId: string | null
  otherTaskId: string | null
  subjectId: string | null
  similarSubjectId: string | null
  courseCode: string | null
  importedTaskCount: number | null
  similarity: number | null
  changes: ReviewChange[] | null
  createdAt: string
  keptAt: string | null
  autoDeleteAt: string | null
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

// Lo que devuelve la API de tareas: la tarea y si tiene cambios locales («Mis cambios», hito 5).
export interface TaskResponse extends Task {
  hasLocalChanges: boolean
}

// «Mis cambios» (CP-008, contrato § 2.7).
export type TaskChangeKind = 'mine' | 'moodleOverride'
export type TaskChangeField = 'title' | 'description' | 'dueDate' | 'dueTime' | 'subjectId'
export const TASK_CHANGE_FIELDS: TaskChangeField[] = ['title', 'description', 'dueDate', 'dueTime', 'subjectId']

export interface TaskChange {
  id: string
  // Agrupa los campos guardados en una misma versión de la tarea.
  versionId: string
  kind: TaskChangeKind
  field: TaskChangeField
  moodleValue: string | null
  myValue: string | null
  changedAt: string
}

// GET /api/stats (CP-011).
export interface AccountStats {
  completedTotal: number
  open: number
}
