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
