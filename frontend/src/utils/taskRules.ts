// =============================================================================
// utils/taskRules.ts — reglas de validación de una tarea en el frontend
// =============================================================================
// Las mismas que aplica el backend (task.service.ts). Las repetimos aquí para
// avisar junto al campo mientras se escribe, sin esperar al servidor; el
// backend sigue siendo quien manda (si alguien salta el formulario, responde 400).

// Máximo de caracteres del título (decisión de Leo, 2026-12-14). Se mide con
// `.length` sobre el título SIN espacios en los extremos, igual que el backend.
export const TITLE_MAX_LENGTH = 250

// A partir de aquí mostramos el contador «N/250»: antes solo sería ruido.
export const TITLE_COUNTER_FROM = 200

export function titleLength(title: string): number {
  return title.trim().length
}

export function isTitleTooLong(title: string): boolean {
  return titleLength(title) > TITLE_MAX_LENGTH
}

export const TITLE_TOO_LONG_MESSAGE = `El título no puede tener más de ${TITLE_MAX_LENGTH} caracteres.`

// -----------------------------------------------------------------------------
// Descripción (Q-05, decisión de Leo 2026-12-17). Espejo de backend/services/description.rules.ts.
// Máximo 3 000 caracteres, SOLO para lo que escribe la persona. Una tarea importada de Moodle puede traer
// una descripción más larga: no se rechaza, y editar OTRO campo de esa tarea no debe bloquearse. Por eso
// el límite solo se comprueba si el texto CAMBIÓ respecto al guardado (`current`).
// A diferencia del título, se mide con `.length` sin recortar espacios (igual que el backend).
export const DESCRIPTION_MAX_LENGTH = 3000
export const DESCRIPTION_COUNTER_FROM = 2700
export const DESCRIPTION_TOO_LONG_MESSAGE = `La descripción no puede tener más de ${DESCRIPTION_MAX_LENGTH} caracteres.`

// `current`: la descripción ya guardada de la tarea (`undefined` al crear una nueva).
export function descriptionExceedsLimit(next: string, current?: string): boolean {
  if (current !== undefined && next === current) return false
  return next.length > DESCRIPTION_MAX_LENGTH
}
