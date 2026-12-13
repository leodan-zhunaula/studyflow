// =============================================================================
// api/mode.ts — ¿datos simulados o backend real?
// =============================================================================
// Ajustes y conexión con Moodle se simularon (api/mocks/) mientras el backend no
// tenía esos endpoints. El backend los implementó en su Módulo 2 y la auditoría
// de develop (docs/tecnica/AUDITORIA_DEVELOP.md, A-06) comprobó que las
// respuestas reales coinciden con el contrato, así que ahora el valor por
// defecto es el BACKEND REAL. Los mocks quedan para maquetar sin backend:
// arranca con `VITE_USE_MOCKS=true`.
//
// Por qué importa: con los mocks activos, lo que cambiabas en Configuración
// vivía solo en la memoria del navegador (se perdía al recargar) y nunca llegaba
// a PostgreSQL; la URL de Moodle «guardada» tampoco existía para el backend.
// -----------------------------------------------------------------------------
export const USE_MOCKS = import.meta.env.VITE_USE_MOCKS === 'true'
