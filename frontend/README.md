# StudyFlow · Frontend

Cliente web de StudyFlow: SPA con React, TypeScript, Vite y Tailwind CSS 4. Las tareas, materias, ajustes y la integración con Moodle se leen y modifican mediante la API REST del backend. Documentos, asistente IA y algunas vistas de demostración todavía usan datos locales ficticios.

## Requisitos y comandos

Se necesita Node.js 20 o superior. Desde esta carpeta:

```bash
npm install
npm run dev       # http://localhost:5173; /api se reenvía a localhost:3000
npm test          # pruebas de componentes, hooks, API y utilidades
npm run lint      # oxlint
npm run build     # comprobación TypeScript y compilación de producción
```

Para usar un backend en otro puerto, define `API_PROXY` al iniciar Vite (en PowerShell: `$env:API_PROXY='http://localhost:3999'; npm run dev`).

## Integración con el backend

El cliente HTTP está en `src/api/client.ts`; los módulos de `src/api/` describen las llamadas por recurso. Vite reenvía `/api` al backend para que el navegador use el mismo origen. En Docker, nginx hace ese reenvío. El frontend no accede directamente a PostgreSQL.

El modo real es el predeterminado. `VITE_USE_MOCKS=true` activa mocks solo para ajustes y conexión con Moodle; la variable se incorpora durante la compilación. Ver [la guía de arquitectura](../docs/tecnica/ARQUITECTURA.md), [el contrato API](../docs/api/API_CONTRACT.md) y [la guía Docker](../docs/tecnica/DOCKER.md).

## Estructura principal

- `src/api/`: cliente HTTP y funciones de acceso a la API.
- `src/hooks/`: estado y operaciones de tareas, materias, ajustes, Moodle y Revisión.
- `src/components/`: vistas de tareas, configuración, Moodle y pantallas de demostración.
- `src/demo/`: datos ficticios para funciones sin integración de backend.
- `src/utils/`: reglas y transformaciones de interfaz probadas de forma aislada.

La cobertura de pruebas y el estado de integración se documentan en [AUDITORIA_DEVELOP.md](../docs/tecnica/AUDITORIA_DEVELOP.md).
