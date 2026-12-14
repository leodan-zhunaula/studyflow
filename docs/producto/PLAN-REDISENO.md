# Plan: llevar el rediseño de Figma (v0.4) al código

Documento vivo. Compara lo que existe hoy en `develop` con lo que piden las pantallas del diseño en Figma (01–53) y ordena el trabajo en hitos pequeños que **frontend y backend desarrollan en paralelo**.

Fuentes:
- Reglas de negocio: `docs/producto/REQUISITOS.md` («Reglas v0.4»).
- Contrato entre frontend y backend: `docs/api/API_CONTRACT.md`.
- Reparto y flujo de trabajo: `docs/colaboracion/AGENT_RULES.md`.
- Diseño: archivo de Figma «StudyFlow», con las páginas Pantallas, Componentes, Fundamentos y Evaluación.

Etiquetas: `IMPLEMENTADO` (está en el código de `develop`), `NUEVO` (lo pide el rediseño), `PENDIENTE` (necesita definición o aprobación).

## 1. Estado actual (verificado en `develop`)

| Área | Backend (API) | Frontend | Lo que falta frente al diseño |
|---|---|---|---|
| Tareas: CRUD, completar y listas | `IMPLEMENTADO`: `GET/POST /api/tasks`, `GET/PUT/DELETE /api/tasks/:id`, `PATCH /:id/toggle` | `IMPLEMENTADO` (tema oscuro anterior) | Interfaz nueva: `NUEVO` |
| Tareas «Sin materia» (`subjectId: null`, filtro `?subjectId=none`) | `IMPLEMENTADO` (PR #14) | **Sin adaptar**: `frontend/src/types.ts` declara `subjectId: string` y el formulario exige materia | Adaptar tipos, formulario, filtros y tarjetas: `NUEVO` |
| Hora de entrega opcional (`dueTime: "HH:MM" \| null`) | `IMPLEMENTADO` (PR #14; migración 002) | **Sin adaptar**: no existe `dueTime` en los tipos ni en el formulario | Selector de día y hora (11) y «vencida» con hora: `NUEVO` |
| Borrar una materia con tareas: fusionar (`?tasks=merge&into=`) o dejar sin materia (`?tasks=unassign`) | `IMPLEMENTADO` (PR #14) | **Sin adaptar**: la ventana actual solo reasigna (`PATCH /api/tasks/reassign-subject`) | Ventana de la pantalla 27: `NUEVO` |
| Materias: CRUD y reasignación | `IMPLEMENTADO` | `IMPLEMENTADO` | Interfaz nueva |
| Moodle: sincronizar con botón y archivo de 2 días (v0.2) | `IMPLEMENTADO`: `GET /api/moodle/status`, `POST /api/moodle/sync`, `GET /api/tasks/archived`, `POST /:id/confirm` | `IMPLEMENTADO` | Revisión v0.4, URL por cuenta y «Mis cambios»: `NUEVO` |
| Cuentas, ajustes, notificaciones y recordatorios | No existen | No existen | `NUEVO` |
| PostgreSQL para desarrollo | `IMPLEMENTADO`: `docker-compose.yml` levanta la BD con el esquema y el seed | — | — |

## 2. Qué pide el diseño (por área)

### A. Tareas — pantallas 04, 10, 11, 33, 34 y 44
- Solo el **título** es obligatorio. La materia es opcional («Sin materia»), con filtro propio. **API `IMPLEMENTADO`; interfaz `NUEVO`.**
- La **hora de entrega** es opcional (11 «Elegir día y hora»). Sin hora, la tarea vence al final del día; una hora sin fecha no está permitida (33). **API `IMPLEMENTADO`; interfaz `NUEVO`.**
- Prioridad Media por defecto (`IMPLEMENTADO`). El toggle «Calcular prioridad por cercanía» depende de Ajustes (`NUEVO`).

### B. Materias — pantallas 12, 16 y 27
- Borrar una materia con tareas: **Fusionar**, **Reasignar tarea por tarea** (con `PUT /api/tasks/:id`), **Dejar sin materia** o Cancelar. **API `IMPLEMENTADO`; ventana `NUEVO`.**
- Si la materia vino de Moodle: recordar su código de curso y qué hacer en las próximas sincronizaciones. `NUEVO` (D-07, aprobado: `GET/PUT /api/moodle/courses`).

### C. Cuentas — pantallas 17, 18 y 29–32 (`NUEVO`)
- `user_id` en todas las tablas. Registro, inicio de sesión, cierre de sesión, sesión expirada (`401`) y cambio de contraseña. Sesión en una tabla de PostgreSQL con cookie `httpOnly` (D-02, aprobado).
- **Borrar todos mis datos** pidiendo la contraseña (18) y exportar antes en JSON.

### D. Ajustes — pantallas 14, 15, 17, 20 y 28 (`NUEVO`)
- Ajustes por cuenta:
  - sincronizar al abrir la app;
  - modo de «Ya no está en Moodle» (mantener o borrar a los N días, N ≥ 3);
  - prioridad por cercanía;
  - notificaciones;
  - modo de recordatorio (hora específica o ventana horaria);
  - datos de perfil.
- Zona horaria en los ajustes, por defecto `America/Guayaquil` (D-03, aprobado).
- Tema y acento en el navegador, `localStorage` (D-05, aprobado).

### E. Conexión con Moodle — pantallas 14, 21, 36 y 37 (`NUEVO`)
- URL del calendario **cifrada** y de solo escritura: guardar, probar y desconectar. **Ningún endpoint la devuelve.**
- El estado incluye dominio, última sincronización y último error (37).
- Los nombres por código de curso pasan de `.env` a la BD.

### F. Sincronización y Revisión — pantallas 07, 22–26, 38–40, 42, 43, 45 y 47 (`NUEVO`)
- Filtro de duplicados: UID (`IMPLEMENTADO`), **huella exacta** y **similitud ≥ 80 %** (`NUEVO`).
- Revisión con subpestañas y contador: Ya no está en Moodle, Posible duplicado, Cambió en Moodle, Materias y Volvió a Moodle.
- **Mis cambios** (26) con «Volver a mi versión».
- Una completada sigue completada aunque Moodle la cambie (`IMPLEMENTADO`). El aviso del cambio es `NUEVO`.
- Borrado automático opcional (N ≥ 3 días) solo para «Ya no está en Moodle».

### G. Notificaciones y recordatorios — pantallas 20, 35 y 41 (`NUEVO`)
- Recordatorio por tarea (35, D-04, aprobado) y centro de notificaciones (41). Solo dentro de la app; los canales externos quedan para después del despliegue.

### H. Estados de página y móvil — pantallas 09, 45–53 (`NUEVO`, solo frontend)
Vacío, sin resultados, cargando, sin conexión, cajón de navegación y hojas inferiores. No necesitan endpoints nuevos.

## 3. Estrategia: trabajo en paralelo coordinado por el contrato

Frontend (Claude, rama `feature/frontend`) y backend (Antigravity, rama `feature/backend`) avanzan **a la vez**, cada uno en su worktree. Ninguno espera a que el otro termine todo su trabajo. **La integración depende de contratos estables**, no del orden en que se termina.

Flujo de cada hito:
1. **Contrato aprobado.** El propietario del proyecto aprueba la parte de `docs/api/API_CONTRACT.md` que cubre el hito, incluidas las decisiones pendientes de las que dependa (ver `API_CONTRACT.md` § 7). Ambos agentes la estudian antes de empezar.
2. **Backend.** Antigravity implementa los endpoints, la persistencia y la lógica de negocio con sus pruebas, y abre un PR hacia `develop`.
3. **Frontend.** Al mismo tiempo, Claude implementa la interfaz, los componentes, la navegación y los estados según el contrato aprobado, y abre un PR hacia `develop`.
4. **Simulación mientras tanto.** Si el endpoint aún no está en `develop`, Claude usa datos simulados o un adaptador temporal en `frontend/src/api/`. Deben tener **exactamente la forma del contrato** y estar marcados como temporales (`// MOCK hasta …`). No se inventan campos ni rutas alternativas; si algo falta, se hace una propuesta en `CHANGE_PROPOSALS.md`.
5. **Integración.** Cuando ambos PR están en `develop`, el frontend sustituye la simulación por la llamada real y se verifica el flujo completo: pruebas de cada lado y, cuando exista, E2E con Playwright.

Si durante el hito el contrato resulta insuficiente o ambiguo, se sigue el protocolo de cambios de `AGENT_RULES.md` § 3. Ningún agente lo modifica por su cuenta.

## 4. Hitos propuestos

El orden refleja las **dependencias de datos**, no turnos entre agentes: en cada fila, ambas columnas pueden avanzar a la vez una vez aprobado su contrato. Desde el 2026-12-12 el propietario no escribe código (ver `CLAUDE.md`): las piezas que esta tabla le reservaba (columna «Parte del propietario» de la versión anterior) las implementa el agente responsable de esa capa dentro de su hito. Siguen listadas como recordatorio de qué debe cubrirse.

| # | Hito | Backend (Antigravity) | Frontend (Claude) | Depende de | Pieza pequeña que cubre el agente |
|---|---|---|---|---|---|
| 0 | **Base del rediseño** | — | Tokens de Figma en Tailwind v4, componentes base, sidebar y navegación, estados de página (48–51), móvil | Nada (no necesita API nueva) | Un componente (p. ej. Badge) |
| 1 | **Tareas v0.4** | `IMPLEMENTADO` (PR #14). Prueba de «crear con solo el título»: **hecha** (2026-12-14) | Adaptar tipos (`subjectId: null`, `dueTime`), formulario mínimo (33), día y hora (11), «Sin materia» (34), ventana de borrar materia (27) | Nada | Prueba de integración de «crear con solo el título» |
| 2 | **Preparar cuentas** | Tabla `users`, `user_id` en todas las tablas y cuenta por defecto mientras no haya inicio de sesión | Nada visible: el contrato de los recursos no cambia | — | Consulta SQL que comprueba que ninguna fila quedó sin `user_id` |
| 3 | **Ajustes y conexión con Moodle** | `GET/PUT /api/settings`, URL cifrada, probar conexión y nombres de curso en BD | Configuración: General (28), Sincronización (14, 19, 21), Notificaciones (20), Moodle sin configurar y con error (36, 37) | Hito 2 (D-03, D-05 y D-07 aprobadas) | Validación de N ≥ 3 días |
| 4 | **Revisión v0.4** | **`IMPLEMENTADO` y probado en el backend (2026-12-14)**: huella, similitud, Ya no está, Volvió a Moodle, cambios y completadas, **Materias**, `GET/PUT /moodle/courses`, `GET /review`, `POST /review/:id/resolve`, borrado automático, **CP-006** (archivo v0.2 → Revisión; endpoints obsoletos) y **CP-007** (hora de Moodle en la zona del estudiante). **Pendiente:** borrar los endpoints obsoletos cuando el frontend confirme que no los usa. Ver [`AUDITORIA_DEVELOP.md`](../tecnica/AUDITORIA_DEVELOP.md) § 2 quater, quinquies y sexies | Moodle → Resumen y Revisión (07, 22–25, 38–40, 47) | Hito 3 (D-09 aprobada) | Normalizar el título para la huella (función pura y pruebas) |
| 5 | **Mis cambios** | Copia de Moodle e historial con «Volver a mi versión» | Bloque desplegable (26) | Hito 4 | Prueba de «Volver a mi versión» |
| 6 | **Notificaciones y recordatorios dentro de la app** | Generación de avisos y endpoints de notificaciones | Centro de notificaciones (41) y recordatorio por tarea (35) | Hito 3 (D-03 y D-04 aprobadas) | Consulta de recordatorios pendientes |
| 7 | **Autenticación** (hito 10 de la hoja de ruta) | Registro, sesión, contraseña con bcrypt, exportar y borrar mis datos con contraseña | Iniciar sesión, crear cuenta, sesión expirada, perfil y seguridad (17, 18, 29–32) | Hito 2 (D-02 y D-08 aprobadas) | Prueba de «una cuenta no ve las tareas de otra» (`404`) |

Documentos (05) y Asistente IA (06) siguen fuera de este plan hasta que existan los hitos 11 y 12 de la hoja de ruta y su contrato.

## 5. Decisión técnica (ya implementada): cómo se guarda la hora

`IMPLEMENTADO` en el PR #14. La hora se guarda en **dos columnas**: `due_date DATE` y `due_time TIME` (opcional). Un `CHECK` impide guardar una hora sin fecha.

- **Por qué no `due_at TIMESTAMPTZ`:** un instante exacto obliga a decidir la zona horaria al guardar. «Sin hora» se convertiría en un 23:59 inventado que habría que distinguir de un 23:59 real, y las tareas de Moodle sin hora se moverían de día según la zona.
- **Con dos columnas:** «vence al final del día» es `due_time IS NULL` y la fecha nunca cambia de día. La zona horaria del estudiante (D-03, aprobado) se aplicará al calcular «vencida» y al enviar recordatorios.
- **Coste:** para ordenar por vencimiento hay que usar las dos columnas (`ORDER BY due_date, due_time NULLS LAST`).
