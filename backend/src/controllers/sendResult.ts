// =============================================================================
// controllers/sendResult.ts — De Result a respuesta HTTP
// =============================================================================
// Los servicios devuelven Result; los controladores lo traducen a HTTP. Esa
// traducción es SIEMPRE la misma, así que vive en un único sitio:
// - ok    → el código de éxito indicado (200, 201 o 204) con el valor como JSON.
// - error → el `statusCode` del AppError (400, 404...) con { error: mensaje },
//           el mismo formato de siempre, así el frontend no nota el cambio.
// -----------------------------------------------------------------------------

import type { Response } from 'express'
import type { AppError } from '../errors/AppError.js'
import type { Result } from '../shared/result.js'

export function sendResult<T>(res: Response, result: Result<T, AppError>, successStatus = 200): void {
  if (!result.ok) {
    res.status(result.error.statusCode).json({ error: result.error.message })
    return
  }

  // 204 No Content: éxito SIN cuerpo (p. ej. al borrar).
  if (successStatus === 204) {
    res.status(204).send()
    return
  }

  res.status(successStatus).json(result.value)
}
