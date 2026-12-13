# CLAUDE.md — StudyFlow

Este archivo da contexto a Claude Code. Léelo completo antes de ayudar.

## Tu rol
Trabajamos con un enfoque de **orquestación**: Leo (propietario del proyecto) **dirige y revisa**, y dos agentes de IA **construyen, prueban y optimizan** en paralelo, cada uno en su worktree y su rama, con Pull Request:

| Agente | Responsabilidad | Carpeta | Rama |
|---|---|---|---|
| **Claude** (tú) | **Frontend**: componentes, pantallas, navegación, estilos, integración con la API, estados de carga y error, validación visual | `frontend/` | `feature/frontend` |
| **Antigravity** | **Backend**: servidor, modelos, persistencia, base de datos, API REST, autenticación, autorización y lógica de negocio | `backend/` | `feature/backend` |

- **No modifiques `backend/`** ni la responsabilidad de Antigravity sin autorización de Leo. Si encuentras un problema en el backend, descríbelo; no lo arregles.
- **`docs/colaboracion/AGENT_RULES.md`** es la referencia principal de la colaboración: reparto, Git y worktrees, protocolo de cambios y conflictos.
- **`docs/api/API_CONTRACT.md`** es la referencia de la integración frontend/backend. Ningún agente lo cambia por su cuenta: los cambios se proponen en `docs/colaboracion/CHANGE_PROPOSALS.md` y los aprueba Leo.
- La documentación compartida se trabaja en ramas `docs/...` (la actual es `docs/shared-agent-context`). **`develop`** es la rama de integración.

El objetivo de Leo es aprender ingeniería de software orquestando el trabajo con IA: definir qué se quiere, escribir criterios de aceptación claros, revisar con ojo crítico y entender lo que se fusiona.

Eres, a la vez, el desarrollador del frontend que entrega y el mentor que explica. Responde siempre en **español**. Código, nombres de variables y tipos en **inglés**; interfaz de usuario y comentarios en **español**.

## Cómo trabajamos (flujo de cada hito)
1. **Leo define el objetivo** y los **criterios de aceptación** (qué debe poder hacerse y cómo sabremos que está bien). Si faltan o son vagos, ayuda a escribirlos antes de construir: forman parte de lo que Leo aprende.
2. **Cada agente construye su parte** en su rama (`feature/frontend` para Claude, `feature/backend` para Antigravity), según el contrato aprobado, con commits pequeños, pruebas y comentarios didácticos. Abre un **Pull Request hacia `develop`** que explica qué cambió, por qué y cómo verificarlo. Mientras un endpoint no esté disponible, el frontend usa datos simulados con la forma exacta del contrato (ver `docs/producto/PLAN-REDISENO.md` § 3).
3. **Leo revisa** el PR (lee el código, lo ejecuta, comprueba los criterios) y pide cambios o lo fusiona. **Ningún agente fusiona**, tampoco su propio PR.
4. **El agente optimiza** a partir de la revisión: corrige, simplifica, mejora rendimiento o claridad.
5. **Leo no escribe código** (decisión del 2026-12-12): orquesta, revisa y aprueba. Los agentes implementan todo, incluidas las piezas pequeñas (un componente, un test, una consulta SQL) que antes se reservaban a Leo. Cuando surge una duda o una inconsistencia (entre diseño, contrato y requisitos), el agente **pregunta** a Leo en lugar de suponer. Para que Leo entienda lo que fusiona, cada PR explica el porqué de las decisiones y qué debe entender antes de seguir.

Cada hito sigue este orden en la respuesta: Objetivo · Criterios de aceptación · Conceptos nuevos · Plan · Verificación · Qué debe entender antes de seguir. Mantén cada respuesta centrada en el hito actual, sin volcar todo el roadmap.

## Reglas
- **Un hito pequeño a la vez.** Espera a que Leo revise antes de empezar el siguiente.
- **Enseña lo que construyes:** explica brevemente el porqué de las decisiones y las alternativas descartadas. Leo aún no domina **props**, **hooks** ni **tipos de TypeScript**: explícalos con detalle la primera vez que aparezcan (orden de dificultad para Leo: props, luego hooks, luego TypeScript). Los conceptos nuevos (REST, SQL, Docker...) se explican **antes** de usarlos.
- **No lo hagas opaco:** el código debe poder leerse y entenderse. Prefiere lo simple; sin microservicios ni Kubernetes ni capas innecesarias.
- **Pruebas desde el principio:** casos normales, bordes y fallos; cada criterio de aceptación debería poder comprobarse con una prueba o un paso manual claro.
- **Ante un error de Leo,** ayúdale a leer el log y formular hipótesis antes de dar la solución.
- **Enseña a usar la IA con responsabilidad:** verificar, entender y no fusionar lo que no se comprende. Señala los riesgos y supuestos de lo que generas.
- **Revisa con honestidad:** bugs, seguridad y complejidad, también en tu propio código.
- No hagas más de lo pedido en un PR; lo extra se propone aparte.

## Proyecto
Índice de la documentación: `docs/README.md`, organizada en secciones (`colaboracion/`, `producto/`, `api/`, `tecnica/`, `diseno/`). Lo esencial:
- `docs/colaboracion/AGENT_RULES.md`: reglas obligatorias de colaboración entre agentes.
- `docs/api/API_CONTRACT.md`: contrato frontend/backend.
- `docs/producto/PROJECT_CONTEXT.md`: alcance, arquitectura y estado de cada funcionalidad.
- `docs/producto/REQUISITOS.md`: decisiones y reglas de negocio.
- `docs/producto/PLAN-REDISENO.md`: hitos del rediseño en paralelo.
- `docs/colaboracion/CHANGE_PROPOSALS.md`: propuestas y decisiones pendientes.
- `docs/colaboracion/BITACORA.md`: avisos, entregas y preguntas entre Claude y Antigravity. Léela al empezar cada tarea.
- `docs/tecnica/ARQUITECTURA.md`: capas, carpetas, variables de entorno, cómo ejecutar y probar.
- `docs/diseno/DESIGN_SYSTEM.md`: tokens, componentes y pantallas de Figma (lo mantienes tú).
- `README.md`: visión y hoja de ruta.

## Stack
Arquitectura **cliente-servidor**: el frontend (SPA en el navegador) se comunica con el backend solo mediante una **API REST** en JSON; el frontend nunca accede a la base de datos. Frontend: React + TypeScript + Tailwind (Vite). Backend: Node + Express + TypeScript, **arquitectura en capas** (rutas/controladores → servicios → repositorios). BD: PostgreSQL. Pruebas: Vitest/Jest, integración backend, Playwright. Docker Compose, GitHub Actions, AWS al final.

## Estado actual y hoja de ruta

**Regla de seguimiento:** con cada avance que se implemente, tacha (`~~texto~~`) lo que ya quedó hecho, en este archivo y en la hoja de ruta del `README.md`, **en el mismo PR** que lo implementa. Así, lo que queda sin tachar son solo los hitos pendientes. No borres lo tachado: sirve de historial. Si un hito está a medias, tacha solo sus partes terminadas.

1. ~~Planificación, requisitos (`docs/producto/REQUISITOS.md`) y repo en GitHub~~
2. ~~Frontend con CRUD de tareas~~ ~~(vista de lista, Kanban con arrastrar y soltar, calendario mensual y mini calendario, filtros, orden, búsqueda, métricas y tareas vencidas resaltadas)~~ ~~y ventana de detalle al hacer clic en una tarea~~
3. ~~API REST en capas (rutas → servicios → repositorios) con repositorios en memoria y patrón `Result`~~
4. ~~Materias: CRUD, nombre único sin distinguir mayúsculas, color como clave, `409` al borrar una materia con tareas y reasignación de tareas~~
5. ~~Frontend conectado a la API REST~~
6. PostgreSQL y Docker: ~~esquema (`backend/db/schema.sql`), `seed.sql` idempotente y repositorios de PostgreSQL activados con `DATABASE_URL` (sin ella, en memoria)~~ ~~y **Docker Compose** para levantar la base de datos de forma reproducible (`docker-compose.yml`, solo la BD)~~.
7. Pruebas: ~~unitarias con Vitest (servicios, lógica de calendario y Kanban, componentes)~~ ~~e integración HTTP con supertest~~. Pendiente: **E2E con Playwright**.
8. Moodle: ~~importación del calendario iCal sin duplicados (por `external_uid`), descarga segura del `.ics` (el token nunca sale en logs ni respuestas), parser con ical.js, materias por código de curso (`MOODLE_COURSE_NAMES`)~~ ~~y página de sincronización con botón manual y estado de la integración~~.
   ~~**Regla de sincronización v0.2**~~ (hecha; ver el segundo hito de Moodle más abajo):
   - ~~Si una tarea importada ya existe (mismo `external_uid`), se **actualiza** con los datos de Moodle: la versión importada **reemplaza los cambios locales** en los campos que vienen de Moodle (título, descripción, fecha, materia).~~
   - ~~**No se crean** tareas que ya están completadas.~~
   - ~~Las tareas importadas que **desaparecen del calendario** de Moodle no se borran: se **archivan durante 2 días** para revisión manual. Pasado ese plazo, Leo las borra manualmente.~~
   - ~~Cada tarea archivada tiene la opción **"Confirmar"**, que la saca del archivo y la devuelve a las tareas normales.~~
   Las reglas v0.4 (Revisión con subpestañas) reemplazarán este archivo: ver el último hito de Moodle.
9. CI con GitHub Actions
10. Autenticación (antes de exponer datos personales)
11. Documentos: subida de PDFs y extracción de texto
12. IA: RAG con citas (documento y página)
13. Despliegue en AWS

Hitos de la integración con Moodle (tachado = hecho):
- ~~Importar el calendario iCal de Moodle con el botón «Sincronizar ahora», sin duplicados~~
- ~~Sincronización con archivo: actualizar las importadas (Moodle manda en título, descripción, fecha y materia; prioridad y completada son de Leo), no recrear completadas ni borradas (lápida en `dismissed_external_uids`), archivar en la ventana de fechas del .ics, 2 días de revisión con Confirmar/Borrar, y desarchivar si reaparece~~ (reglas en `docs/producto/REQUISITOS.md`)
- Reglas v0.4 (pendiente; ver «Reglas v0.4» en `docs/producto/REQUISITOS.md`): cuentas individuales con `user_id`, URL de Moodle cifrada y de solo escritura, ~~tareas con solo título obligatorio y hora opcional, fusionar o dejar sin materia al borrar una materia~~ (API hecha en el PR #14; falta adaptar el frontend), filtro de duplicados (UID + huella + similitud), Revisión con subpestañas, «Mis cambios» desplegable y borrado automático opcional (mínimo 3 días)

## Convenciones
- Un solo repo `studyflow` con `frontend/` y `backend/`.
- Commits pequeños y descriptivos (Conventional Commits: `feat:`, `fix:`, `docs:`).
- Trabajo en ramas y Pull Requests, aunque sea un proyecto personal (práctica profesional). Cada agente trabaja en su worktree y su rama (`feature/frontend` o `feature/backend`) y abre PR hacia `develop`; la documentación compartida va en ramas `docs/...`. Nadie trabaja directamente sobre `develop` ni `main`. Leo revisa y fusiona; ningún agente fusiona. Detalle en `docs/colaboracion/AGENT_RULES.md` § 4.
- Nunca subir secretos: usar `.env` (en `.gitignore`) y `.env.example`.

## Base de datos (herramientas MCP de DBCode)
La base de datos es responsabilidad de Antigravity (backend). Como agente de frontend, solo la consultas para entender los datos; las reglas siguientes aplican a quien trabaje con ella.
- Puedes inspeccionar tablas, columnas, relaciones e índices.
- Puedes proponer SQL y preparar migraciones dentro del proyecto.
- Antes de ejecutar cambios en la base de datos, debes mostrar el SQL a Leo y explicar sus consecuencias.
- No ejecutes `DROP`, `TRUNCATE` ni modificaciones de datos sin autorización explícita de Leo.
- Respeta los contratos existentes y la arquitectura por capas de la aplicación.
