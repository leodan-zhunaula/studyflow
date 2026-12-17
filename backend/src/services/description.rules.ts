// services/description.rules.ts — Límite de la descripción (Q-05, decisión de Leo 2026-12-17)
// Máximo 3 000 caracteres, SOLO para lo que escribe la persona: crear a mano (POST) o cambiar
// `description` en una edición (PUT). Nunca se aplica a lo que llega de Moodle (importar/sincronizar):
// ahí no se trunca ni se rechaza. Y editar OTRO campo de una tarea cuya descripción ya supera el límite
// no falla: solo se comprueba si la descripción cambia.
export const DESCRIPTION_MAX_LENGTH = 3000
export const DESCRIPTION_TOO_LONG = `La descripción no puede tener más de ${DESCRIPTION_MAX_LENGTH} caracteres.`

// `current`: la descripción ya guardada (undefined al crear).
export function descriptionExceedsLimit(next: string, current?: string): boolean {
  if (current !== undefined && next === current) return false
  return next.length > DESCRIPTION_MAX_LENGTH
}
