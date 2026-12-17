// =============================================================================
// types.ts — los "contratos" de datos de StudyFlow
// =============================================================================
// TypeScript sirve para describir la FORMA de tus datos. Si después escribes
// algo que no cumple esa forma (por ejemplo, olvidas un campo), el editor te
// avisa ANTES de ejecutar la app. Los tipos desaparecen al compilar: no
// existen en el navegador, solo ayudan mientras programas.
//
// Este archivo será la base del contrato con la API y la base de datos.
// -----------------------------------------------------------------------------

// Un "union type" (tipo unión): la variable solo puede valer UNO de estos
// textos exactos. Es mejor que usar `string`, porque 'urgente' o 'Alta' darían
// error de compilación en lugar de colarse como un valor inválido.
export type Priority = 'low' | 'medium' | 'high'

// `interface` describe la forma de un objeto: qué propiedades tiene y de qué
// tipo es cada una. (`type` también serviría; para objetos suele usarse
// `interface`.)
export interface Subject {
  id: string
  name: string
  // CLAVE del color, p. ej. 'blue' o 'emerald' (no clases de Tailwind). La
  // traduce a clases utils/subjectPresets.ts; así la base de datos no guarda
  // detalles de estilo.
  color: string
  // Código del curso de Moodle si la materia vino de allí (contrato § 2.2, solo lectura).
  // La ventana de borrar (27) lo usa para preguntar qué pasa en las próximas sincronizaciones.
  moodleCourseCode?: string | null
}

export interface Task {
  id: string
  title: string
  description: string
  // Guardamos solo el id de la materia, no el objeto completo. Es lo que
  // haremos también en la base de datos (llave foránea `subject_id`).
  // `null` = «Sin materia»: una tarea puede no pertenecer a ninguna (contrato
  // § 2.1). TypeScript nos obliga a contemplar ese caso en cada sitio que la use.
  subjectId: string | null
  priority: Priority
  // `string | null`: o es un texto (fecha en formato 'AAAA-MM-DD') o es null
  // si la tarea no tiene fecha límite. TypeScript te obligará a comprobar el
  // null antes de usar el valor. Usamos texto y no `Date` porque así viaja
  // sin problemas por JSON cuando exista la API.
  dueDate: string | null
  // Hora límite 'HH:MM' (24 h) o null. Sin hora, la tarea vence al final del día
  // (23:59). Solo puede haber hora si hay fecha: el backend lo exige y el
  // formulario lo respeta.
  dueTime: string | null
  // true = la tarea ya está hecha.
  completed: boolean
  // De dónde viene: la creó el usuario ('manual') o se importó de Moodle.
  source: 'manual' | 'moodle'
  // true = Moodle sigue actualizando esta tarea. Pasa a false cuando la «Conservas»
  // desde Revisión: sigue con `source: 'moodle'` pero Moodle ya no la toca (D-09).
  linkedToMoodle: boolean
  // Última vez que una sincronización cambió esta tarea (ISO), o null (manuales).
  moodleUpdatedAt: string | null
  // Enlace a la actividad en el aula virtual («Abrir en Moodle»), o null.
  externalUrl: string | null
  // Recordatorio PROPIO de la tarea (contrato § 2.1). `reminders`: antelaciones en minutos, `[]` = sin
  // recordatorio y ausente o null = usar el general. `reminderAt`: día y hora exactos (CP-010).
  // Opcionales: una tarea creada antes de CP-010 puede no traerlos.
  reminders?: number[] | null
  reminderAt?: string | null
  // Fechas ISO, p. ej. '2026-10-20T21:00:00.000Z'.
  createdAt: string
  updatedAt: string
}

// // Lo que el USUARIO rellena en el formulario. Fíjate que no están id,
// completed, createdAt ni updatedAt: los genera la app, no la persona.
// `Pick` toma de `Task` solo las propiedades que le indicamos, así no
// repetimos las definiciones: si cambias el tipo de `title` en Task, esto se
// actualiza solo.
export type TaskFormValues = Pick<
  Task,
  'title' | 'description' | 'subjectId' | 'priority' | 'dueDate' | 'dueTime'
>
