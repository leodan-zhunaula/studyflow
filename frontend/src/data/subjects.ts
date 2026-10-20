import type { Subject } from '../types'

// Materias de ejemplo, fijas y en memoria. Más adelante vendrán de la base de
// datos (tabla `subjects`). `: Subject[]` le dice a TypeScript que esto es una
// lista de objetos con la forma de `Subject`; si falta un campo, marca error.
export const SUBJECTS: Subject[] = [
  { id: 'web', name: 'Desarrollo Web', color: 'bg-blue-100 text-blue-800' },
  { id: 'bd', name: 'Bases de Datos', color: 'bg-emerald-100 text-emerald-800' },
  { id: 'ing', name: 'Ingeniería de Software', color: 'bg-purple-100 text-purple-800' },
]
