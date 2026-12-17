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
| `tests/smoke.spec.ts` | Humo: backend, base, sincronización y carga de la app. Plantilla para los flujos reales |
| `tests/integracion-hito.spec.ts` | Flujos críticos: crear/editar, descripción de 3 000, recordatorio válido/inválido, histórico, «Mis cambios» con reversión y zona horaria |

**Sin PostgreSQL local:** con el compose QA (`docs/tecnica/auditoria/docker-compose.qa.yml`) arriba, `DB_HOST=localhost DB_PORT=55433 DB_USER=studyflow_qa DB_PASSWORD=qa_only_password npx playwright test`. Solo se crea y borra `studyflow_test_e2e` dentro de ese contenedor.

## Escribir una prueba nueva
```ts
import { test, expect } from '../fixtures'
test('mi flujo', async ({ page }) => { await page.goto('/'); /* … */ })
```
- Importa `test` desde `../fixtures` (no desde `@playwright/test`): así cada prueba parte de datos conocidos.
- Para cambiar lo que «dice Moodle»: `request.post(`${MOODLE}/feed`, { data: '<contenido .ics>' })` y luego sincroniza.
- Prefiere selectores por **rol y texto** (`getByRole`, `getByText`) o `data-testid`. Hoy el frontend casi no tiene `data-testid`: ver la petición al frontend en `docs/colaboracion/BITACORA.md`.

## Qué falta (lo escribe cada sesión en su área)
Los flujos de usuario (crear/editar/completar tareas, Revisión v0.4, materias, ajustes) se escriben cuando el frontend confirme los selectores estables. Esta carpeta es **infraestructura + humo**, no la cobertura completa.
