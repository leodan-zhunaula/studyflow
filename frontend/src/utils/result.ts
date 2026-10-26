// =============================================================================
// utils/result.ts — El patrón Result (versión frontend)
// =============================================================================
// Es la MISMA idea que backend/src/shared/result.ts: una función que puede
// fallar DEVUELVE { ok: true, value } o { ok: false, error } en vez de lanzar.
// Está duplicado a propósito: frontend y backend son proyectos separados (cada
// uno con su package.json) y compartir código entre ellos exigiría montar un
// paquete común, una capa extra que hoy no compensa por 10 líneas.
//
// Ver el comentario del backend para la explicación completa de genéricos
// (`T`, `E`), unión discriminada y `never`.
// -----------------------------------------------------------------------------

export type Result<T, E> = { ok: true; value: T } | { ok: false; error: E }

export function ok<T>(value: T): Result<T, never> {
  return { ok: true, value }
}

export function err<E>(error: E): Result<never, E> {
  return { ok: false, error }
}
