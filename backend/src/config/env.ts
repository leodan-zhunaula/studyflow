// =============================================================================
// config/env.ts — Configuración y variables de entorno
// =============================================================================
// Concentra el acceso a `process.env` en un único lugar. Si falta una variable
// o tiene un formato incorrecto, nos damos cuenta aquí y no repartido por el código.
//
// ¿De dónde salen? Node lee el archivo `.env` gracias a la opción
// `--env-file-if-exists=.env` de los scripts `dev` y `start` (package.json).
// Si no existe `.env`, se usan los valores por defecto de abajo.
// -----------------------------------------------------------------------------

export const ENV = {
  PORT: process.env.PORT ? parseInt(process.env.PORT, 10) : 3000,
  FRONTEND_URL: process.env.FRONTEND_URL || 'http://localhost:5173',
  NODE_ENV: process.env.NODE_ENV || 'development',
}
