// =============================================================================
// middlewares/errorHandler.ts — Manejo centralizado de errores
// =============================================================================
// ¿CÓMO FUNCIONA EL MANEJO DE ERRORES EN EXPRESS?
// En Express, un middleware que tiene CUATRO parámetros `(err, req, res, next)`
// es reconocido automáticamente como un "Error Handler".
//
// Cualquier error lanzado en un controlador o servicio y pasado a `next(error)`
// llegará directamente aquí.
//
// Con el patrón Result (shared/result.ts), los errores ESPERADOS (400, 404) ya
// no llegan aquí: los responde `sendResult` en el controlador. Este middleware
// queda para lo INESPERADO (bugs, JSON mal formado, fallos de infraestructura).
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
  // Caso 1: Un AppError lanzado con `throw`. Los servicios ya los DEVUELVEN como
  // Result, pero lo mantenemos como red de seguridad por si algún código nuevo
  // vuelve a lanzarlo: así seguiría respondiendo con el código correcto.
  if (err instanceof AppError) {
    // Igual que `sendResult`: `code` y `field` solo si existen, para que el
    // frontend marque el campo con error también cuando el error se lanzó.
    const body: { error: string; code?: string; field?: string } = { error: err.message }
    if (err.code) body.code = err.code
    if (err.field) body.field = err.field
    res.status(err.statusCode).json(body)
    return
  }

  // Caso 2: Error de sintaxis JSON en el cuerpo de la petición (ej. el cliente envió un JSON mal formado)
  if (err instanceof SyntaxError && 'status' in err && err.status === 400 && 'body' in err) {
    res.status(400).json({
      error: 'Formato JSON inválido en el cuerpo de la solicitud.',
    })
    return
  }

  // Caso 2 bis: cuerpo demasiado grande (más de 100 kB, el límite de express.json).
  // Es un error del CLIENTE: 413, no un 500 «inesperado».
  if (typeof err === 'object' && err !== null && 'type' in err && err.type === 'entity.too.large') {
    res.status(413).json({ error: 'El cuerpo de la solicitud es demasiado grande.' })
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
