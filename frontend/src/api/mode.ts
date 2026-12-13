// =============================================================================
// api/mode.ts — ¿datos simulados o backend real?
// =============================================================================
// Los endpoints de ajustes y de conexión con Moodle son `NUEVO` en el contrato y
// el backend aún no los tiene. Mientras tanto el frontend usa simulaciones con la
// forma exacta del contrato (api/mocks/). Cuando el backend esté fusionado, basta
// con arrancar con `VITE_USE_MOCKS=false` (o cambiar este valor por defecto) y las
// mismas funciones llaman a `/api/...` de verdad: ningún componente cambia.
// -----------------------------------------------------------------------------
export const USE_MOCKS = import.meta.env.VITE_USE_MOCKS !== 'false'
