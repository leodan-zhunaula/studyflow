# StudyFlow

Aplicación personal para estudiantes universitarios: un gestor de tareas por materia combinado con un asistente de IA que responde preguntas usando tus propios PDFs, citando documento y página.

> Proyecto de aprendizaje: el objetivo es entender, construir, probar y desplegar cada parte.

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
2. Frontend: CRUD de tareas en memoria
3. Backend: API REST en memoria
4. PostgreSQL y conexión real
5. Pruebas (unitarias e integración)
6. Autenticación (antes de exponer datos)
7. Documentos: subida y extracción de texto
8. IA: RAG con citas
9. Docker
10. CI/CD con GitHub Actions
11. Despliegue en AWS

## Cómo ejecutar (se completará con cada hito)
```bash
cd frontend
npm install
npm run dev
```

## Cómo trabajar con Claude Code
Abre la carpeta en VS Code y ejecuta `claude`. Claude lee `CLAUDE.md` automáticamente y actúa como mentor. Detalles de decisiones en `docs/REQUISITOS.md`.
