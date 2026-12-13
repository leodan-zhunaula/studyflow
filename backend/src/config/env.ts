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

export const DEFAULT_ACCOUNT_ID = '00000000-0000-4000-8000-000000000001'

export const ENV = {
  PORT: process.env.PORT ? parseInt(process.env.PORT, 10) : 3000,
  FRONTEND_URL: process.env.FRONTEND_URL || 'http://localhost:5173',
  NODE_ENV: process.env.NODE_ENV || 'development',
  // Cuenta activa por defecto mientras no exista inicio de sesión.
  DEFAULT_USER_ID: process.env.DEFAULT_USER_ID || DEFAULT_ACCOUNT_ID,
  // Cadena de conexión a PostgreSQL, p. ej. postgres://usuario:clave@localhost:5432/studyflow_dev
  // Contiene la contraseña: va SOLO en `.env` (que está en .gitignore), nunca en el código.
  // Si no está definida, el servidor arranca con repositorios EN MEMORIA.
  DATABASE_URL: process.env.DATABASE_URL || '',
  // URL del calendario iCal exportado de Moodle. CONTIENE EL TOKEN personal:
  // va SOLO en `.env`, nunca en el código, en respuestas de la API ni en logs.
  MOODLE_ICAL_URL: process.env.MOODLE_ICAL_URL || '',
  // Nombre de materia por código de curso: 'codigo=Nombre;codigo2=Nombre 2'.
  // Moodle manda códigos como 03110107_03110287_0311714 en lugar del nombre.
  MOODLE_COURSE_NAMES: process.env.MOODLE_COURSE_NAMES || '',
  // Clave simétrica (64 hex o 32 bytes base64) para cifrar la URL de Moodle en BD.
  // Nunca en código ni en la imagen Docker: solo en variables de entorno.
  MOODLE_ENCRYPTION_KEY: process.env.MOODLE_ENCRYPTION_KEY || '',
}
