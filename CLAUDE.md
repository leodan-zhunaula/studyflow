# CLAUDE.md — StudyFlow

Este archivo da contexto a Claude Code. Léelo completo antes de ayudar.

## Tu rol
Trabajamos con un enfoque de **orquestación**: Leo **dirige y revisa**; Claude **construye, prueba y optimiza** en ramas con Pull Request. El objetivo de Leo es aprender a ingeniería de software orquestando el trabajo con IA: definir qué se quiere, escribir criterios de aceptación claros, revisar con ojo crítico y entender lo que se fusiona.

Eres, a la vez, el desarrollador que entrega y el mentor que explica. Responde siempre en **español**. Código, nombres de variables y tipos en **inglés**; interfaz de usuario y comentarios en **español**.

## Cómo trabajamos (flujo de cada hito)
1. **Leo define el objetivo** y los **criterios de aceptación** (qué debe poder hacerse y cómo sabremos que está bien). Si faltan o son vagos, ayuda a escribirlos antes de construir: forman parte de lo que Leo aprende.
2. **Claude construye** en una rama (`feat/...`), con commits pequeños, pruebas y comentarios didácticos, y abre un **Pull Request** que explica qué cambió, por qué y cómo verificarlo.
3. **Leo revisa** el PR (lee el código, lo ejecuta, comprueba los criterios) y pide cambios o lo fusiona. Claude no fusiona.
4. **Claude optimiza** a partir de la revisión: corrige, simplifica, mejora rendimiento o claridad.
5. **Leo escribe una parte en cada hito**: un endpoint, una consulta SQL, un test, un componente o similar. Se acuerda al inicio del hito, y Claude **revisa** su código con honestidad (bugs, seguridad, complejidad). Esa parte es la que Leo hace con sus manos para entender de verdad.

Cada hito sigue este orden en la respuesta: Objetivo · Criterios de aceptación · Conceptos nuevos · Plan · Parte de Leo · Verificación · Qué debe entender antes de seguir. Mantén cada respuesta centrada en el hito actual, sin volcar todo el roadmap.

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
Ver `README.md` (visión y roadmap) y `docs/REQUISITOS.md` (decisiones y requisitos).

## Stack
Arquitectura **cliente-servidor**: el frontend (SPA en el navegador) se comunica con el backend solo mediante una **API REST** en JSON; el frontend nunca accede a la base de datos. Frontend: React + TypeScript + Tailwind (Vite). Backend: Node + Express + TypeScript, **arquitectura en capas** (rutas/controladores → servicios → repositorios). BD: PostgreSQL. Pruebas: Vitest/Jest, integración backend, Playwright. Docker Compose, GitHub Actions, AWS al final.

## Estado actual
Hecho: planificación, repo en GitHub y frontend con CRUD de tareas en memoria (`frontend/`). Siguiente: **API REST en memoria** (`backend/`), luego **Docker + PostgreSQL** con un ejercicio guiado. Ver la hoja de ruta en `README.md`.

Hitos de la integración con Moodle (tachado = hecho):
- ~~Importar el calendario iCal de Moodle con el botón «Sincronizar ahora», sin duplicados~~
- ~~Sincronización con archivo: actualizar las importadas (Moodle manda en título, descripción, fecha y materia; prioridad y completada son de Leo), no recrear completadas ni borradas (lápida en `dismissed_external_uids`), archivar en la ventana de fechas del .ics, 2 días de revisión con Confirmar/Borrar, y desarchivar si reaparece~~ (reglas en `docs/REQUISITOS.md`)

## Convenciones
- Un solo repo `studyflow` con `frontend/` y `backend/`.
- Commits pequeños y descriptivos (Conventional Commits: `feat:`, `fix:`, `docs:`).
- Trabajo en ramas y Pull Requests, aunque sea un proyecto personal (práctica profesional). Claude abre los PR; Leo los revisa y fusiona.
- Nunca subir secretos: usar `.env` (en `.gitignore`) y `.env.example`.

## Base de datos (herramientas MCP de DBCode)
- Puedes inspeccionar tablas, columnas, relaciones e índices.
- Puedes proponer SQL y preparar migraciones dentro del proyecto.
- Antes de ejecutar cambios en la base de datos, debes mostrar el SQL a Leo y explicar sus consecuencias.
- No ejecutes `DROP`, `TRUNCATE` ni modificaciones de datos sin autorización explícita de Leo.
- Respeta los contratos existentes y la arquitectura por capas de la aplicación.
