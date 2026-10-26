// =============================================================================
// errors/AppError.ts — Errores operacionales personalizados
// =============================================================================
// ¿QUÉ PROBLEMA RESUELVE?
// En Express, si lanzas un `throw new Error("No existe")`, por defecto Express
// responderá con un código 500 (Error del Servidor). Pero que un recurso no
// exista NO es un error del servidor, es un error del cliente (código 404).
//
// Al heredar de la clase nativa `Error` y agregar la propiedad `statusCode`,
// podemos lanzar errores específicos desde cualquier capa (controlador o servicio)
// y el middleware de errores sabrá exactamente qué código HTTP devolver.
// -----------------------------------------------------------------------------

export class AppError extends Error {
  public readonly statusCode: number
  public readonly isOperational: boolean

  constructor(message: string, statusCode: number = 400) {
    super(message)
    this.statusCode = statusCode
    // Los errores operacionales son los esperados en el negocio (datos inválidos, no encontrado).
    // Los no operacionales son bugs de código o caídas de BD (inesperados).
    this.isOperational = true

    // Mantiene la traza de pila (stack trace) limpia
    Error.captureStackTrace(this, this.constructor)
  }
}

// 404 Not Found: El recurso pedido no existe
export class NotFoundError extends AppError {
  constructor(message: string = 'Recurso no encontrado') {
    super(message, 404)
  }
}

// 400 Bad Request: Los datos enviados por el cliente no son válidos
export class ValidationError extends AppError {
  constructor(message: string = 'Datos de solicitud no válidos') {
    super(message, 400)
  }
}

// 409 Conflict: la petición es válida, pero choca con el estado actual de los
// datos (p. ej. borrar una materia que todavía tiene tareas).
export class ConflictError extends AppError {
  constructor(message: string = 'La operación entra en conflicto con los datos existentes') {
    super(message, 409)
  }
}
