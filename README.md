# StudyFlow

Aplicación personal para estudiantes universitarios: un gestor de tareas por materia combinado con un asistente de IA que responde preguntas usando tus propios PDFs, citando documento y página.

> Proyecto de aprendizaje con un enfoque de **orquestación**: Leo dirige y revisa (define objetivos y criterios de aceptación, revisa Pull Requests) y Claude construye, prueba y optimiza. En cada hito Leo escribe además una parte con sus manos (un endpoint, una consulta SQL, un test...) y Claude la revisa.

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
├── docs/       # REQUISITOS.md y notas de diseño
├── CLAUDE.md   # contexto para Claude Code
└── README.md
```

## Hoja de ruta
1. ✅ Planificación y requisitos
2. ✅ Frontend: CRUD de tareas en memoria
3. Backend: API REST en memoria (Express + TypeScript, en capas)
4. Docker + PostgreSQL: contenedor de la base de datos y conexión real (con un ejercicio guiado)
5. Pruebas (unitarias e integración) y CI con GitHub Actions
6. Autenticación (antes de exponer datos)
7. Documentos: subida y extracción de texto
8. IA: RAG con citas
9. Despliegue en AWS

Extra (integración con Moodle):
- ~~Importar el calendario de Moodle (.ics) con un botón~~
- ~~Actualizar lo importado, recordar lo borrado y archivar lo que desaparece del calendario (2 días de revisión)~~

## Cómo trabajamos cada hito
1. **Leo** define el objetivo y los criterios de aceptación.
2. **Claude** construye en una rama y abre un Pull Request.
3. **Leo** revisa, ejecuta, pide cambios y fusiona.
4. **Claude** optimiza según la revisión.
5. **Leo** escribe una parte del hito y **Claude** la revisa.

Más detalle en `CLAUDE.md`.

## Cómo ejecutar (se completará con cada hito)
```bash
cd frontend
npm install
npm run dev
```

## Cómo trabajar con Claude Code
Abre la carpeta en VS Code y ejecuta `claude`. Claude lee `CLAUDE.md` automáticamente y trabaja con el flujo de arriba. Detalles de decisiones en `docs/REQUISITOS.md`.
