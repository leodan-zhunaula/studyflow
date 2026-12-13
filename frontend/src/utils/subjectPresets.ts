export interface SubjectColorPreset {
  id: string
  label: string
  dotClass: string
}

// Las 8 claves de color son las de la API (contrato § 2.2). Cada una tiene un
// token `subject/<clave>` en tokens.css. En Figma la pastilla de una materia es
// NEUTRA (punto de color + nombre en texto secundario): así se lee con cualquier
// color de materia y no depende solo del color.
export const SUBJECT_PRESET_COLORS: SubjectColorPreset[] = [
  { id: 'blue', label: 'Azul Eléctrico', dotClass: 'bg-subject-blue-dot' },
  { id: 'cyan', label: 'Cian Neón', dotClass: 'bg-subject-cyan-dot' },
  { id: 'indigo', label: 'Índigo Profundo', dotClass: 'bg-subject-indigo-dot' },
  { id: 'emerald', label: 'Esmeralda Tech', dotClass: 'bg-subject-emerald-dot' },
  { id: 'purple', label: 'Púrpura Cuántico', dotClass: 'bg-subject-purple-dot' },
  { id: 'rose', label: 'Rosa Láser', dotClass: 'bg-subject-rose-dot' },
  { id: 'amber', label: 'Ámbar Plasma', dotClass: 'bg-subject-amber-dot' },
  { id: 'sky', label: 'Cielo Frío', dotClass: 'bg-subject-sky-dot' },
]

// La API guarda solo la CLAVE del color ('blue', 'emerald'…). Aquí la
// traducimos a una clase de Tailwind COMPLETA, porque Tailwind solo genera las
// clases que aparecen enteras en el código. Una clave desconocida cae en neutro.
export function getSubjectDotClass(color: string): string {
  return SUBJECT_PRESET_COLORS.find((p) => p.id === color)?.dotClass ?? 'bg-text-muted'
}

// Clase de la pastilla con el nombre de la materia: igual para todas.
export const SUBJECT_PILL_CLASS = 'bg-bg-surface-hover text-text-secondary'
