export interface SubjectColorPreset {
  id: string
  label: string
  dotClass: string
  pillClass: string
}

// Las 8 claves de color son las de la API (contrato § 2.2). Cada una tiene tres
// tokens en tokens.css: -dot (el punto), -soft (fondo de la pastilla) y -text
// (texto AA sobre ese fondo).
export const SUBJECT_PRESET_COLORS: SubjectColorPreset[] = [
  {
    id: 'blue',
    label: 'Azul Eléctrico',
    dotClass: 'bg-subject-blue-dot',
    pillClass: 'bg-subject-blue-soft text-subject-blue-text',
  },
  {
    id: 'cyan',
    label: 'Cian Neón',
    dotClass: 'bg-subject-cyan-dot',
    pillClass: 'bg-subject-cyan-soft text-subject-cyan-text',
  },
  {
    id: 'indigo',
    label: 'Índigo Profundo',
    dotClass: 'bg-subject-indigo-dot',
    pillClass: 'bg-subject-indigo-soft text-subject-indigo-text',
  },
  {
    id: 'emerald',
    label: 'Esmeralda Tech',
    dotClass: 'bg-subject-emerald-dot',
    pillClass: 'bg-subject-emerald-soft text-subject-emerald-text',
  },
  {
    id: 'purple',
    label: 'Púrpura Cuántico',
    dotClass: 'bg-subject-purple-dot',
    pillClass: 'bg-subject-purple-soft text-subject-purple-text',
  },
  {
    id: 'rose',
    label: 'Rosa Láser',
    dotClass: 'bg-subject-rose-dot',
    pillClass: 'bg-subject-rose-soft text-subject-rose-text',
  },
  {
    id: 'amber',
    label: 'Ámbar Plasma',
    dotClass: 'bg-subject-amber-dot',
    pillClass: 'bg-subject-amber-soft text-subject-amber-text',
  },
  {
    id: 'sky',
    label: 'Cielo Frío',
    dotClass: 'bg-subject-sky-dot',
    pillClass: 'bg-subject-sky-soft text-subject-sky-text',
  },
]

// La API guarda solo la CLAVE del color ('blue', 'emerald'…). Aquí la
// traducimos a clases de Tailwind COMPLETAS, porque Tailwind solo genera las
// clases que aparecen enteras en el código. Una clave desconocida cae en neutro.
function findPreset(color: string): SubjectColorPreset | undefined {
  return SUBJECT_PRESET_COLORS.find((p) => p.id === color)
}

// Clase del "punto" de color (barra lateral, calendario).
export function getSubjectDotClass(color: string): string {
  return findPreset(color)?.dotClass ?? 'bg-text-muted'
}

// Clase de la "pastilla" con el nombre de la materia (tarjetas de tarea).
export function getSubjectPillClass(color: string): string {
  return findPreset(color)?.pillClass ?? 'bg-bg-column text-text-secondary'
}
