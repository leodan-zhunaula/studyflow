// =============================================================================
// middlewares/errorHandler.ts — Manejo centralizado de errores
// =============================================================================
// ¿CÓMO FUNCIONA EL MANEJO DE ERRORES EN EXPRESS?
// En Express, un middleware que tiene CUATRO parámetros `(err, req, res, next)`
// es reconocido automáticamente como un "Error Handler".
//
// Cualquier error lanzado en un controlador o servicio y pasado a `next(error)`
// llegará directamente aquí.
// -----------------------------------------------------------------------------

import type { Request, Response, NextFunction } from 'express'
import { AppError } from '../errors/AppError.js'

// Middleware para rutas que no existen (404)
export function notFoundHandler(req: Request, res: Response): void {
  res.status(404).json({
    error: `Ruta no encontrada: ${req.method} ${req.originalUrl}`,
  })
}

// Middleware global de errores
// Nota: los 4 parámetros son obligatorios para que Express sepa que es el manejador de errores
export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  // Caso 1: Es un error operacional conocido (nuestra clase AppError)
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      error: err.message,
    })
    return
  }

  // Caso 2: Error de sintaxis JSON en el cuerpo de la petición (ej. el cliente envió un JSON mal formado)
  if (err instanceof SyntaxError && 'status' in err && err.status === 400 && 'body' in err) {
    res.status(400).json({
      error: 'Formato JSON inválido en el cuerpo de la solicitud.',
    })
    return
  }

  // Caso 3: Error inesperado (bug, caída, error no controlado)
  // Lo imprimimos en la consola del servidor para poder depurar, pero NUNCA
  // enviamos detalles internos ni la traza al cliente por seguridad.
  console.error('[Error Inesperado]:', err)

  res.status(500).json({
    error: 'Ocurrió un error interno en el servidor.',
  })
}
