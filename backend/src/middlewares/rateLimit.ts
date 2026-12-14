// =============================================================================
// middlewares/rateLimit.ts — Límite de peticiones por cuenta (protección de rutas)
// =============================================================================
// Guardar, probar o sincronizar Moodle hace que NUESTRO servidor descargue una
// URL de internet. Aunque CP-004 ya impide destinos internos, sin un límite
// alguien podría usar esas rutas en bucle: para cargar el servidor, para
// molestar al Moodle de la universidad (que podría bloquear nuestra IP) o
// para probar URL una tras otra. Con un tope por cuenta y por minuto, el uso
// normal (unos pocos clics) nunca lo nota.
//
// Es una «ventana fija» en memoria: cuenta las peticiones de cada cuenta
// durante `windowMs` y responde 429 Too Many Requests al pasar de `max`.
// Limitaciones conocidas (aceptables hoy, con una sola instancia del backend):
//   - se reinicia al reiniciar el servidor;
//   - con varias instancias (AWS, hito 13) cada una contaría por su lado; ahí
//     se movería a la base de datos o a un servicio como Redis.
// -----------------------------------------------------------------------------

import type { RequestHandler } from 'express'

export interface RateLimitOptions {
  max: number
  windowMs: number
  now?: () => number
}

export function rateLimitPerAccount({ max, windowMs, now = Date.now }: RateLimitOptions): RequestHandler {
  const windows = new Map<string, { startedAt: number; count: number }>()

  return (req, res, next) => {
    const key = req.userId
    const current = now()
    let entry = windows.get(key)
    if (!entry || current - entry.startedAt >= windowMs) {
      entry = { startedAt: current, count: 0 }
      windows.set(key, entry)
    }
    entry.count += 1
    if (entry.count > max) {
      const retryAfter = Math.ceil((entry.startedAt + windowMs - current) / 1000)
      res.setHeader('Retry-After', String(retryAfter))
      res.status(429).json({ error: `Demasiados intentos con Moodle. Espera ${retryAfter} s y vuelve a probar.` })
      return
    }
    next()
  }
}
