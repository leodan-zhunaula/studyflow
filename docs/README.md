# Documentación de StudyFlow

Índice de la documentación compartida. Es la fuente de referencia para quienes desarrollan StudyFlow: Leo, propietario del proyecto (dirige y aprueba; es el nombre que el repositorio usa desde su inicio), Claude (frontend, rama `feature/frontend`) y Antigravity (backend, rama `feature/backend`). La rama de integración es `develop`.

## Orden de lectura

| # | Archivo | Qué contiene | Para qué sirve |
|---|---|---|---|
| 1 | [`AGENT_RULES.md`](AGENT_RULES.md) | Responsabilidades de cada agente, flujo de Git, protocolo de cambios y resolución de conflictos | Reglas **obligatorias**. Léelo antes de tocar el repositorio |
| 2 | [`PROJECT_CONTEXT.md`](PROJECT_CONTEXT.md) | Qué es StudyFlow, alcance, módulos, flujos, arquitectura y qué está implementado, qué es nuevo y qué está pendiente | Entender el sistema y el rediseño sin depender de conversaciones previas |
| 3 | [`API_CONTRACT.md`](API_CONTRACT.md) | Convenciones, entidades, endpoints actuales y nuevos, relación con cada pantalla y estados | **Contrato** entre frontend y backend. Ninguno lo cambia por su cuenta |
| 4 | [`CHANGE_PROPOSALS.md`](CHANGE_PROPOSALS.md) | Registro de propuestas de cambio al contrato o a la arquitectura | Proponer un cambio y dejar constancia de la decisión de Leo |
| 5 | [`REQUISITOS.md`](REQUISITOS.md) | Requisitos, decisiones de Leo y reglas de negocio (v0.4), con criterios de aceptación | Origen de las reglas de negocio. Si contradice al contrato, avisa a Leo |
| 6 | [`PLAN-REDISENO.md`](PLAN-REDISENO.md) | Estado actual frente al diseño, estrategia de trabajo en paralelo y hitos con sus dependencias | Qué hace cada agente en cada hito y qué decisiones necesita |

## Etiquetas de estado

Todos los documentos usan las mismas etiquetas:

| Etiqueta | Significado |
|---|---|
| `IMPLEMENTADO` | Existe en el código de la rama `develop` |
| `NUEVO` | Lo requiere el rediseño de Figma; todavía no existe en el código |
| `PENDIENTE` | Necesita definición o aprobación de Leo antes de implementarse |
| `POR VERIFICAR` | No hay evidencia suficiente en el código ni en el diseño |

## Otras fuentes

- **Diseño:** archivo de Figma «StudyFlow». Las páginas son Pantallas (01–53), Componentes, Fundamentos (tokens y guías) y Evaluación (contraste, usabilidad y simulación de implementación).
- **Código:** `backend/` (API REST) y `frontend/` (SPA). `CLAUDE.md` y `README.md` en la raíz contienen la hoja de ruta.
