# StudyFlow

Aplicación personal para estudiantes universitarios: un gestor de tareas por materia combinado con un asistente de IA que responde preguntas usando tus propios PDFs, citando documento y página.

> Proyecto de aprendizaje con un enfoque de **orquestación**: Leo (propietario del proyecto) dirige y revisa (define objetivos y criterios de aceptación, revisa Pull Requests) y dos agentes de IA construyen, prueban y optimizan en paralelo: **Claude** el frontend y **Antigravity** el backend. Leo no escribe código: los agentes implementan todo y le preguntan ante cualquier duda o inconsistencia. Reglas de colaboración: `docs/colaboracion/AGENT_RULES.md`.

## Funciones (MVP)
- Tareas con materia, prioridad, fecha de vencimiento y estado.
- Filtros y orden; avisos de tareas vencidas o próximas.
- Materias y subida de PDFs.
- Preguntas a la IA con respuestas citadas.

## Arquitectura
Cliente-servidor: **React + TypeScript + Tailwind** (frontend) habla por **API REST** con un backend **Node + Express + TypeScript** en capas (rutas → servicios → repositorios) sobre **PostgreSQL**. Los PDFs se guardan en disco local (S3 más adelante) y su texto se indexa para RAG.

```
studyflow/
├── frontend/   # React + Vite
├── backend/    # Express (en capas)
├── docs/       # documentación compartida: colaboración, producto, API, técnica y diseño (índice en docs/README.md)
├── docker-compose.yml  # BD + backend + frontend (ver docs/tecnica/DOCKER.md)
├── CLAUDE.md   # contexto para Claude Code (agente de frontend)
└── README.md
```

## Hoja de ruta
Lo tachado ya está implementado; lo que queda sin tachar está pendiente. El detalle de cada hito está en `CLAUDE.md`.

1. ~~Planificación y requisitos~~
2. ~~Frontend: CRUD de tareas, Kanban, calendario y detalle de tarea~~
3. ~~Backend: API REST en memoria (Express + TypeScript, en capas)~~
4. ~~Materias con reasignación de tareas~~ y ~~frontend conectado a la API~~
5. PostgreSQL: ~~esquema, seed y repositorios~~ · ~~Docker Compose (solo la BD)~~
6. Pruebas: ~~unitarias e integración~~ · Playwright pendiente
7. Moodle: ~~importación del calendario iCal y página de sincronización~~ · ~~actualización de tareas importadas y archivo de 2 días~~ · reglas v0.4 pendientes (ver «Extra»)
8. CI con GitHub Actions
9. Autenticación (antes de exponer datos)
10. Documentos: subida y extracción de texto
11. IA: RAG con citas
12. Despliegue en AWS

Extra (integración con Moodle):
- ~~Importar el calendario de Moodle (.ics) con un botón~~
- ~~Actualizar lo importado, recordar lo borrado y archivar lo que desaparece del calendario (2 días de revisión)~~
- Reglas v0.4 (plan en `docs/producto/PLAN-REDISENO.md`): ~~materia y hora opcionales, fusionar o dejar sin materia al borrar una materia (API)~~ · cuentas, URL cifrada, Revisión con subpestañas, «Mis cambios» y frontend del rediseño pendientes

## Cómo trabajamos cada hito
1. **Leo** define el objetivo y los criterios de aceptación, y aprueba la parte del contrato de la API (`docs/api/API_CONTRACT.md`) que necesita el hito.
2. **Claude** (frontend, rama `feature/frontend`) y **Antigravity** (backend, rama `feature/backend`) construyen en paralelo, cada uno en su worktree, y abren Pull Requests hacia `develop`.
3. **Leo** revisa, ejecuta, pide cambios y fusiona. Ningún agente fusiona.
4. El agente responsable optimiza según la revisión.
5. Los agentes implementan también las piezas pequeñas (un componente, un test, una consulta); Leo solo revisa y aprueba.

Ramas: `develop` es la rama de integración; la documentación compartida va en ramas `docs/...`. Más detalle en `docs/colaboracion/AGENT_RULES.md` y `CLAUDE.md`.

## Cómo ejecutar (se completará con cada hito)
Todo con Docker (BD + backend + frontend en http://localhost:8080; detalle en `docs/tecnica/DOCKER.md`):
```bash
cp .env.example .env   # y pon una MOODLE_ENCRYPTION_KEY generada (ver el archivo)
docker compose up -d --build
```

O para desarrollar con recarga al guardar (`docker compose up -d db` si quieres PostgreSQL):
```bash
# Backend (http://localhost:3000). Sin DATABASE_URL en backend/.env usa datos en memoria.
cd backend
npm install
npm run dev

# Frontend (http://localhost:5173), en otra terminal
cd frontend
npm install
npm run dev
```

## Cómo trabajar con Claude Code
Abre el worktree del frontend en VS Code y ejecuta `claude`. Claude lee `CLAUDE.md` automáticamente y trabaja con el flujo de arriba, solo en `frontend/`. Detalles de decisiones en `docs/producto/REQUISITOS.md`; contrato con el backend en `docs/api/API_CONTRACT.md`.
