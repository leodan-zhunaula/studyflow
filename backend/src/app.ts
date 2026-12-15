// =============================================================================
// app.ts — Configuración de la aplicación Express
// =============================================================================
// ¿POR QUÉ SEPARAR app.ts DE server.ts?
// Esta es una buena práctica de arquitectura:
// - `app.ts` configura middlewares, rutas y manejadores de error (pero NO arranca el servidor).
// - `server.ts` solo hace `app.listen(puerto)`.
//
// Beneficio: cuando escribamos pruebas de integración (con Supertest/Vitest),
// podremos importar `app` directamente y probar las peticiones en memoria SIN
// tener que abrir puertos de red reales.
// -----------------------------------------------------------------------------

import express from 'express'
import cors from 'cors'
import { ENV } from './config/env.js'
import { createApiRouter, type ApiOptions } from './routes/index.js'
import { createInMemoryRepositories, type Repositories } from './repositories/index.js'
import { errorHandler, notFoundHandler } from './middlewares/errorHandler.js'

// Sin argumentos usa repositorios EN MEMORIA: así las pruebas no necesitan base de datos.
export function createApp(
  repositories: Repositories = createInMemoryRepositories(),
  apiOptions: ApiOptions = {},
): express.Application {
  const app = express()

  // Endurecimiento básico de cabeceras (hallazgo de la prueba de seguridad):
  // no anunciar la tecnología del servidor y pedir al navegador que no «adivine»
  // el tipo de contenido de las respuestas.
  app.disable('x-powered-by')
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff')
    next()
  })

  // 1. Middleware de CORS: permite que el frontend (Vite en http://localhost:5173)
  // pueda hacer peticiones al backend sin ser bloqueado por la seguridad del navegador.
  app.use(
    cors({
      origin: ENV.FRONTEND_URL,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
      allowedHeaders: ['Content-Type', 'Authorization'],
      // Para que el navegador deje leer la cabecera de campos ignorados (CP-009).
      exposedHeaders: ['X-Ignored-Fields'],
    }),
  )

  // 2. Middleware para parsear cuerpos de peticiones en formato JSON (`req.body`)
  app.use(express.json())

  // 3. Montamos las rutas de la API bajo el prefijo /api
  app.use('/api', createApiRouter(repositories, apiOptions))

  // 4. Manejador para cualquier ruta no encontrada (404)
  app.use(notFoundHandler)

  // 5. Manejador global de errores (siempre al final de todos los middlewares y rutas)
  app.use(errorHandler)

  return app
}
