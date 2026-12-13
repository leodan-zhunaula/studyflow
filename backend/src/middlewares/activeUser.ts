// =============================================================================
// middlewares/activeUser.ts — Cuenta activa por defecto (transición)
// =============================================================================
// Mientras no exista inicio de sesión, todas las peticiones operan sobre la
// cuenta por defecto configurada en `.env` (`DEFAULT_USER_ID`).
// Cuando llegue el módulo de autenticación, este middleware leerá la cookie de
// sesión y asignará `req.userId` desde la sesión (o responderá 401).
// -----------------------------------------------------------------------------

import type { NextFunction, Request, Response } from 'express'

declare global {
  namespace Express {
    interface Request {
      userId: string
    }
  }
}

export function createActiveUserMiddleware(defaultUserId: string) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    req.userId = defaultUserId
    next()
  }
}
