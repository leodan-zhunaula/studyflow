# Pruebas end-to-end (Playwright)

Prueban StudyFlow **de punta a punta**: el frontend real en un navegador, el backend real y PostgreSQL.
Corren en una **pila aislada**: no usan tu Docker ni la base `studyflow_dev`.

```
Moodle falso :3212  →  backend :3211 (PostgreSQL `studyflow_test_e2e`)  →  frontend :5273 (VITE_USE_MOCKS=false)
```

## Requisitos
- PostgreSQL local y un `.env` en la **raíz del repositorio** con `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD` (ver `.env.example`). El usuario debe poder crear bases. Solo se crea y se borra la base `studyflow_test_e2e`.
- Dependencias instaladas: `npm ci` en `backend/` y en `frontend/`.
- Una vez: `cd e2e && npm install && npm run install:browsers`.

## Ejecutar
```bash
cd e2e
npm test              # headless
npm run test:headed   # con el navegador visible
npm run test:ui       # modo interactivo de Playwright
npm run report        # abre el informe HTML de la última ejecución
```
Variables útiles: `E2E_KEEP_DB=true` (no borra la base al terminar, para inspeccionarla), `E2E_FRONTEND_PORT`, `E2E_BACKEND_PORT`, `FAKE_MOODLE_PORT`.
Al terminar verás avisos «error en una conexión ociosa»: es el backend de prueba perdiendo la conexión cuando se borra la base; no es un fallo.

## Cómo está organizado
| Archivo | Para qué |
|---|---|
| `playwright.config.ts` | Levanta los 3 servidores y configura el navegador (es-EC, zona America/Guayaquil) |
| `support/start-backend.cjs` | Crea la base (`schema.sql` + `seed.sql`) y arranca el backend contra ella |
| `support/fake-moodle.cjs` | «Moodle» falso con un `.ics` fijo; `POST /feed` lo reemplaza y `POST /reset` lo restaura |
| `support/pg.cjs`, `support/db.ts` | Crear, vaciar y consultar la base de prueba (solo nombres `studyflow_test_*`) |
| `fixtures.ts` | Antes de cada prueba: vacía y re-siembra la base y restaura el Moodle falso |
| `tests/smoke.spec.ts` | Humo (4 pruebas): backend, base, sincronización y carga de la app |
| `tests/integracion-hito.spec.ts` | Flujos de usuario del hito 5 y sus dependencias (13 pruebas, abajo) |

**Sin PostgreSQL local:** con el compose QA (`docs/tecnica/auditoria/docker-compose.qa.yml`) arriba, `DB_HOST=localhost DB_PORT=55433 DB_USER=studyflow_qa DB_PASSWORD=qa_only_password npx playwright test`. Solo se crea y borra `studyflow_test_e2e` dentro de ese contenedor.

## Escribir una prueba nueva
```ts
import { test, expect } from '../fixtures'
test('mi flujo', async ({ page }) => { await page.goto('/'); /* … */ })
```
- Importa `test` desde `../fixtures` (no desde `@playwright/test`): así cada prueba parte de datos conocidos.
- Para cambiar lo que «dice Moodle»: `request.post(`${MOODLE}/feed`, { data: '<contenido .ics>' })` y luego sincroniza.
- Usa selectores por **rol y nombre accesible** (`getByRole`, `getByLabel`). El frontend no añade `data-testid` a propósito (respuesta a Q-16 en `docs/colaboracion/BITACORA.md`); si necesitas uno concreto, pídelo allí con el nombre.

## Flujos cubiertos por `tests/integracion-hito.spec.ts`
El frontend REAL en Chromium contra el backend REAL y PostgreSQL. Los selectores son roles y nombres accesibles (respuesta a Q-16 en la bitácora); no hay `data-testid`. Las fechas de recordatorio usan 2030 y se ajusta `created_at` por SQL para no depender del día de ejecución.

| Grupo | Qué comprueba |
|---|---|
| Tareas | Crear una tarea desde el formulario y editarla desde el editor; ambas quedan en PostgreSQL |
| Descripción (Q-05) | 3 001 caracteres: aviso «N/3000» y «Crear tarea» desactivado, sin llegar al servidor; 3 000 se crea. Una tarea de Moodle con 3 500 caracteres se edita en otro campo sin bloquearse |
| Recordatorio (CP-010) | Aviso válido: se guarda (`reminderAt` con zona) y se lee tras recargar. Anterior a la creación y posterior a la fecha límite: mensaje junto al campo, «Guardar cambios» desactivado y nada se envía. Un preset (1 hora antes) viaja como `reminders: [60]` |
| Histórico (CP-011) | Completar sube `GET /api/stats`; la tarjeta «Completado · histórico» coincide; borrar una completada **no** baja el histórico; la nota de 24 h de «Completadas» es visible |
| Mis cambios (CP-008) | Sincroniza, edita una tarea de Moodle, el Moodle falso cambia el mismo evento, se acepta lo de Moodle y desde la interfaz «Volver a mi versión» restaura el título y lo persiste; una tarea manual no muestra «Mis cambios» |
| Zona horaria (Q-11) | Con el navegador en `Europe/Madrid` la cuenta pasa a esa zona al abrir; con la misma zona no se envía ningún `PUT /settings` |

## Qué no cubre todavía
Revisión v0.4 (22–25), Materias (crear/editar/borrar), Ajustes, notificaciones (siguen con datos de ejemplo) y la vista móvil no tienen flujos E2E. Se añaden por sesión cuando se toque cada área.
