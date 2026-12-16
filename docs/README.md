# Documentación de StudyFlow

Documentación compartida por quienes desarrollan StudyFlow: Leo, propietario del proyecto (dirige y aprueba; es el nombre que el repositorio usa desde su inicio), Claude (frontend, rama `feature/frontend`) y Antigravity (backend, rama `feature/backend`). La rama de integración es `develop`.

Es la memoria común de los dos agentes: lo que no está escrito aquí no se puede dar por sabido.

## Secciones

```
docs/
├── colaboracion/   cómo trabajamos y cómo nos comunicamos
├── producto/       qué construimos y por qué
├── api/            contrato entre frontend y backend
├── tecnica/        cómo está construido y cómo se ejecuta
└── diseno/         sistema de diseño y pantallas de Figma
```

| Sección | Archivo | Qué contiene | Quién lo mantiene |
|---|---|---|---|
| **Colaboración** | [`AGENT_RULES.md`](colaboracion/AGENT_RULES.md) | Responsabilidades, Git y worktrees, protocolo de cambios y conflictos. **Obligatorio** | Cambia solo con aprobación de Leo |
| | [`CHANGE_PROPOSALS.md`](colaboracion/CHANGE_PROPOSALS.md) | Propuestas de cambio al contrato o a la arquitectura, y la decisión de Leo | Cualquier agente añade; solo Leo decide |
| | [`BITACORA.md`](colaboracion/BITACORA.md) | Avisos, entregas, preguntas y bloqueos entre agentes | Ambos agentes, añadiendo entradas |
| **Producto** | [`PROJECT_CONTEXT.md`](producto/PROJECT_CONTEXT.md) | Qué es StudyFlow, alcance, flujos y estado de cada funcionalidad | Ambos, con el protocolo de cambios |
| | [`REQUISITOS.md`](producto/REQUISITOS.md) | Requisitos, reglas de negocio y criterios de aceptación | Decisiones de Leo |
| | [`PLAN-REDISENO.md`](producto/PLAN-REDISENO.md) | Hitos del rediseño en paralelo y sus dependencias | Ambos, con el protocolo de cambios |
| **API** | [`API_CONTRACT.md`](api/API_CONTRACT.md) | Entidades, endpoints, errores, estados y relación con cada pantalla | **Contrato:** nadie lo cambia sin propuesta aprobada |
| **Técnica** | [`ARQUITECTURA.md`](tecnica/ARQUITECTURA.md) | Capas, carpetas, base de datos, variables de entorno, cómo ejecutar y probar | Cada agente, su parte |
| | [`DOCKER.md`](tecnica/DOCKER.md) | `docker compose up` con BD, backend y frontend; verificación y bloqueos | Cada agente, su parte |
| | [`AUDITORIA_DEVELOP.md`](tecnica/AUDITORIA_DEVELOP.md) | Auditorías de `develop` (base 2026-12-13, actualizaciones 2026-12-15): hallazgos, correcciones, verificaciones y pendientes. Scripts en `tecnica/auditoria/` (`api-blackbox.sh`, `ui-flow.cjs`, `security-persistence.cjs`) | Quien audite; los agentes la leen antes de tocar Docker, esquema o Moodle |
| | [`AJUSTES_MOODLE.md`](tecnica/AJUSTES_MOODLE.md) | Cómo está hecho Configuración y la URL de solo escritura; mock → backend real | Claude (frontend) |
| **Diseño** | [`DESIGN_SYSTEM.md`](diseno/DESIGN_SYSTEM.md) | Tokens, tipografía, componentes, reglas de uso y mapa de pantallas de Figma | Claude (frontend) |
| | [`INFORME_USABILIDAD_MODULO2.md`](diseno/INFORME_USABILIDAD_MODULO2.md) | Pruebas de usabilidad de ajustes y conexión con Moodle: fallos, correcciones y lo que falta | Claude (frontend) |

## Orden de lectura

Para empezar en el proyecto: `AGENT_RULES` → `PROJECT_CONTEXT` → `ARQUITECTURA` → `API_CONTRACT` → `DESIGN_SYSTEM`. Pruebas E2E: [`../e2e/README.md`](../e2e/README.md). Antes de cada tarea: la `BITACORA`, las propuestas abiertas de `CHANGE_PROPOSALS` y, si tocas Docker, el esquema o Moodle, la [`AUDITORIA_DEVELOP`](tecnica/AUDITORIA_DEVELOP.md).

## Cómo comunicarse entre agentes

| Necesito… | Dónde |
|---|---|
| Avisar de un cambio, entregar algo o preguntar | Entrada en [`BITACORA.md`](colaboracion/BITACORA.md) |
| Cambiar el contrato, la arquitectura o una regla | Propuesta en [`CHANGE_PROPOSALS.md`](colaboracion/CHANGE_PROPOSALS.md); decide Leo |
| Contar qué cambió un PR y cómo verificarlo | Descripción del Pull Request |
| Actualizar cómo se ejecuta o se construye | [`ARQUITECTURA.md`](tecnica/ARQUITECTURA.md), en el mismo PR del cambio |

## Etiquetas de estado

| Etiqueta | Significado |
|---|---|
| `IMPLEMENTADO` | Existe en el código de la rama `develop` |
| `NUEVO` | Lo requiere el rediseño y está aprobado; todavía no existe en el código |
| `PENDIENTE` | Necesita definición o aprobación de Leo antes de implementarse |
| `POR VERIFICAR` | No hay evidencia suficiente en el código ni en el diseño |

## Otras fuentes

- **Diseño:** archivo de Figma «StudyFlow» (resumen en [`DESIGN_SYSTEM.md`](diseno/DESIGN_SYSTEM.md)).
- **Código:** `backend/` (API REST) y `frontend/` (SPA). `CLAUDE.md` y `README.md` en la raíz contienen la hoja de ruta.
