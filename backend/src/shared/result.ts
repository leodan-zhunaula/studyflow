// =============================================================================
// shared/result.ts — El patrón Result
// =============================================================================
// ¿QUÉ PROBLEMA RESUELVE?
// Con `throw`, la firma de una función MIENTE por omisión:
//
//   async getTaskById(id: string): Promise<Task>
//
// promete devolver una Task, pero puede lanzar un NotFoundError, y nada en el
// tipo te avisa. Si olvidas el try/catch, el error se escapa.
//
// Con Result, el fallo forma parte del TIPO de retorno:
//
//   async getTaskById(id: string): Promise<Result<Task, AppError>>
//
// Quien llama RECIBE un objeto que puede ser de dos formas, y TypeScript no le
// deja usar `.value` hasta que compruebe `.ok`. Olvidar el caso de error pasa
// a ser un error de compilación, no un fallo en producción.
//
// ¿CUÁNDO Result Y CUÁNDO throw?
// - Result → errores ESPERADOS del negocio: "no existe", "título vacío",
//   "materia inválida". Son parte normal del funcionamiento.
// - throw  → errores INESPERADOS: un bug, la base de datos caída. Esos siguen
//   llegando al middleware `errorHandler`, que responde 500 sin dar detalles.
// -----------------------------------------------------------------------------

// Unión discriminada: `ok` es la propiedad que distingue las dos variantes.
//   if (result.ok) { result.value }  ← aquí TypeScript sabe que hay `value`
//   else           { result.error }  ← y aquí que hay `error`
// `T` y `E` son GENÉRICOS: "huecos" para tipos que se rellenan al usarlo, p. ej.
// Result<Task, AppError> o Result<void, ValidationError>.
export type Result<T, E> = { ok: true; value: T } | { ok: false; error: E }

// Atajos para construir cada variante sin escribir el objeto a mano.
// `never` significa "este hueco no se usa": ok(task) no tiene error posible, y
// TypeScript acepta Result<Task, never> donde se espera Result<Task, AppError>.
export function ok<T>(value: T): Result<T, never> {
  return { ok: true, value }
}

export function err<E>(error: E): Result<never, E> {
  return { ok: false, error }
}
