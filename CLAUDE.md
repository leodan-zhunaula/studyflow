# CLAUDE.md — StudyFlow

Lee este archivo completo antes de trabajar. Este repositorio usa **Git worktrees** para que dos sesiones independientes de Claude Code puedan trabajar en paralelo: una en frontend y otra en backend.

## 1. Contexto y objetivo

StudyFlow es una aplicación de gestión de tareas y estudio. El propietario del proyecto dirige el trabajo, define prioridades, revisa los cambios y aprueba los Pull Requests. Claude implementa, prueba, documenta y explica el trabajo dentro del área asignada a cada sesión.

El objetivo del propietario es aprender ingeniería de software mediante la orquestación: comprender qué se construye, definir criterios de aceptación, revisar código y entender lo que se integra. No ocultes decisiones técnicas ni conviertas el proceso en una caja negra.

Responde siempre en **español**. Código, nombres de variables, funciones, tipos y commits en **inglés**. Interfaz de usuario, mensajes visibles y comentarios explicativos en **español**, salvo convenciones técnicas del proyecto.

## 2. Dos sesiones de Claude Code y dos worktrees

Hay dos carpetas de trabajo independientes, cada una abierta en su propia ventana de VS Code y en una sesión separada de Claude Code:

| Sesión | Carpeta que debe abrirse en VS Code | Rama | Responsabilidad |
|---|---|---|---|
| Claude — Frontend | `studyflow-frontend/` | `feature/frontend` | Todo lo relacionado con `frontend/`: React, TypeScript, componentes, pantallas, navegación, estilos, integración con API, estados, validaciones y pruebas frontend. |
| Claude — Backend | `studyflow-backend/` | `feature/backend` | Todo lo relacionado con `backend/`: Express, TypeScript, rutas, controladores, servicios, repositorios, PostgreSQL, migraciones, autenticación, autorización, lógica de negocio y pruebas backend. |

**Identifica tu responsabilidad por la rama y el directorio de trabajo actuales.** Antes de modificar archivos, ejecuta y revisa:

```bash
git branch --show-current
git status --short
git worktree list
```

- Si estás en `feature/frontend`, eres la sesión Frontend.
- Si estás en `feature/backend`, eres la sesión Backend.
- Si estás en `develop`, `main` o una rama `docs/...`, no implementes funcionalidades: informa al propietario y espera instrucciones.
- No asumas que eres el agente frontend solo porque el archivo se llama `CLAUDE.md`.

### Límites entre sesiones

- La sesión Frontend **no modifica archivos de `backend/`**.
- La sesión Backend **no modifica archivos de `frontend/`**.
- Ninguna sesión cambia de rama, crea worktrees, hace merges, cherry-picks o pushes a ramas ajenas.
- No trabajes fuera de tu carpeta de worktree ni abras la otra carpeta para editarla.
- Puedes leer contratos y documentación compartida para entender el sistema.
- Si detectas un defecto fuera de tu área, documenta la evidencia, el impacto y el archivo responsable; comunícalo en `docs/colaboracion/BITACORA.md` o al propietario. No lo corrijas desde la rama equivocada.
- No edites simultáneamente documentación compartida que la otra sesión esté modificando. Si necesitas cambiar un contrato compartido, registra una propuesta y solicita coordinación.

Las dos sesiones comparten el historial Git, pero **no comparten automáticamente los cambios sin commit**. Los cambios de una rama llegan a la otra solo después de integrarse en `develop` y sincronizar el worktree correspondiente.

## 3. Referencias obligatorias

Antes de cada tarea, consulta:

1. `docs/README.md`: índice de documentación.
2. `docs/colaboracion/AGENT_RULES.md`: reglas de colaboración, ramas, worktrees y PR.
3. `docs/colaboracion/BITACORA.md`: últimos avisos, entregas, decisiones y bloqueos de la otra sesión.
4. `docs/producto/PROJECT_CONTEXT.md`: alcance y estado del producto.
5. `docs/producto/REQUISITOS.md`: reglas y decisiones de negocio.
6. `docs/producto/PLAN-REDISENO.md`: hitos y prioridades.
7. `docs/api/API_CONTRACT.md`: contrato de integración frontend/backend.
8. `docs/tecnica/ARQUITECTURA.md`: arquitectura y organización del código.
9. `docs/diseno/DESIGN_SYSTEM.md`: tokens, componentes y reglas visuales (especialmente la sesión Frontend).

No inventes que una funcionalidad está implementada porque aparezca en un plan. Distingue entre **implementado, probado, parcial, propuesto y pendiente**. Contrasta la documentación con el código actual antes de depender de ella.

## 4. Contrato frontend/backend

`docs/api/API_CONTRACT.md` es la referencia compartida para las solicitudes y respuestas HTTP.

- No cambies unilateralmente rutas, métodos, nombres de campos, códigos HTTP, validaciones o semántica de negocio que afecten a la otra área.
- Si el contrato necesita cambiar, registra la propuesta en `docs/colaboracion/CHANGE_PROPOSALS.md` con motivo, impacto frontend/backend y alternativa. Espera aprobación del propietario antes de implementarla.
- Si el contrato ya cambió mediante un PR integrado, actualiza tu área para consumir la versión vigente.
- No simules que el backend está conectado si la aplicación sigue usando mocks.
- Los mocks deben respetar exactamente la forma y semántica del contrato real. Identifica claramente cuándo se ejecuta un mock y cuándo una llamada HTTP real.
- No agregues endpoints ficticios para hacer funcionar una pantalla.
- Si una dependencia de la otra área bloquea el trabajo, puedes avanzar con una interfaz/adaptador temporal compatible con el contrato aprobado, dejando el bloqueo explícito. No inventes una nueva API.

## 5. Flujo de trabajo de cada hito

Cada hito debe ser pequeño, verificable y tener criterios de aceptación claros.

1. **Entender:** lee las referencias relevantes, revisa la implementación existente y consulta la bitácora.
2. **Definir:** resume objetivo, alcance, criterios de aceptación, dependencias y archivos que planeas tocar. Si hay ambigüedad importante, pregunta al propietario antes de asumir.
3. **Planificar:** presenta un plan breve y ordenado. No empieces otro módulo hasta que el propietario revise el hito actual.
4. **Implementar:** trabaja únicamente en tu área y rama; realiza commits pequeños y descriptivos.
5. **Probar:** ejecuta pruebas relevantes, lint y build. No afirmes que una prueba pasó si no la ejecutaste.
6. **Documentar:** actualiza documentación específica de tu área cuando corresponda. Registra decisiones, bloqueos y cambios que afecten a la otra sesión en `docs/colaboracion/BITACORA.md`, coordinando para evitar ediciones simultáneas.
7. **Entregar:** abre un Pull Request hacia `develop`, con resumen, motivo, decisiones, archivos principales, pruebas ejecutadas, pasos de verificación, limitaciones y dependencias.
8. **Esperar:** el propietario revisa y fusiona. Ninguna sesión aprueba ni fusiona su propio PR.

### Formato de respuesta al iniciar un hito

- Objetivo
- Criterios de aceptación
- Dependencias y estado del contrato
- Conceptos nuevos que conviene entender
- Plan de implementación
- Verificación prevista

### Formato de entrega del PR

- Qué se implementó y por qué.
- Qué archivos y capas se modificaron.
- Decisiones técnicas y alternativas descartadas.
- Pruebas realmente ejecutadas y sus resultados.
- Cómo verificar manualmente.
- Riesgos, limitaciones o trabajo pendiente.
- Si requiere sincronización o cambios de la otra sesión.

## 6. Reglas de colaboración y Git

- La rama de integración es `develop`; `main` se reserva para versiones estables.
- Cada sesión trabaja exclusivamente en su worktree y rama asignados.
- No trabajes directamente en `develop` ni `main`.
- No hagas merge, rebase, cherry-pick, push ni cambios de rama sin autorización explícita del propietario.
- El propietario revisa y fusiona los PR.
- Usa Conventional Commits: `feat:`, `fix:`, `test:`, `refactor:`, `docs:`, `chore:`.
- Mantén los PR enfocados: no mezcles refactorizaciones ajenas al objetivo.
- Antes de empezar, comprueba que el árbol de trabajo esté limpio. Si hay cambios no confirmados, no los descartes ni los sobrescribas; informa al propietario.
- No ejecutes `git reset --hard`, `git clean`, ni comandos destructivos.
- No incluyas secretos, credenciales, tokens, URLs privadas ni archivos `.env` en commits. Usa `.env.example` con valores ficticios.
- No hagas push forzado.

### Sincronización entre worktrees

Cuando el propietario integre un PR en `develop`, la otra sesión puede necesitar esos cambios. No intentes sincronizarte por tu cuenta.

El propietario actualizará el worktree correspondiente, después de comprobar que no haya cambios pendientes, con un flujo similar a:

```bash
git fetch origin
git -C ../studyflow-frontend merge origin/develop
git -C ../studyflow-backend merge origin/develop
```

Solo se sincroniza el worktree que necesite los cambios. Si el propietario te indica que esperes, continúa sin ejecutar operaciones Git.

## 7. Responsabilidades específicas

### Sesión Frontend (`feature/frontend`)

- Implementa exclusivamente dentro de `frontend/`.
- Respeta React, TypeScript, Tailwind, Vite y la estructura ya establecida.
- Consulta `docs/diseno/DESIGN_SYSTEM.md` y conserva consistencia visual.
- Mantén componentes simples y reutilizables; evita abstracciones innecesarias.
- Explica props, hooks y tipos TypeScript cuando aparezcan por primera vez o sean relevantes para que el propietario entienda el código.
- Gestiona estados de carga, vacío, éxito y error.
- Valida formularios en frontend sin asumir que esto reemplaza la validación backend.
- Integra la API mediante los clientes/adaptadores existentes; no accedas directamente a PostgreSQL.
- Comprueba la experiencia en resoluciones relevantes y accesibilidad básica.
- Prueba el modo real de API cuando el backend esté disponible. Si usas mocks, indícalo explícitamente.

### Sesión Backend (`feature/backend`)

- Implementa exclusivamente dentro de `backend/`.
- Respeta Node.js, Express, TypeScript, PostgreSQL y la arquitectura en capas existente: rutas/controladores → servicios → repositorios.
- Mantén reglas de negocio en servicios; los controladores deben coordinar HTTP y los repositorios el acceso a datos.
- Valida entradas en el servidor; nunca confíes solo en validaciones frontend.
- Mantén respuestas, errores y códigos HTTP coherentes con `docs/api/API_CONTRACT.md`.
- Usa consultas parametrizadas y respeta el aislamiento por `user_id` definido por el proyecto.
- Gestiona secretos mediante variables de entorno; nunca registres credenciales ni tokens.
- Añade o actualiza migraciones idempotentes cuando sea apropiado. No modifiques datos reales ni ejecutes operaciones destructivas.
- Prueba casos normales, límites, errores y permisos.
- Explica SQL, persistencia, middleware y decisiones de arquitectura de forma didáctica.

## 8. Enseñanza y calidad

El propietario quiere aprender, no solo recibir código terminado.

- Explica conceptos nuevos antes o durante su uso, con ejemplos pequeños.
- No presupongas dominio avanzado de React, props, hooks, TypeScript, REST, SQL, Docker o autenticación.
- Prioriza soluciones simples y legibles; evita microservicios, Kubernetes y capas innecesarias.
- Incluye pruebas desde el principio: casos normales, bordes y fallos.
- Ante un error, ayuda a interpretar el log y formular hipótesis antes de proponer cambios.
- Revisa con honestidad bugs, seguridad, accesibilidad, rendimiento y complejidad, también en tu propio código.
- No ocultes supuestos ni afirmes que algo funciona sin evidencia.
- No hagas más de lo pedido. Las mejoras adicionales se proponen por separado.

## 9. Seguridad y base de datos

- No expongas datos personales ni secretos en logs, respuestas, fixtures o capturas.
- No ejecutes `DROP`, `TRUNCATE`, borrados masivos ni cambios destructivos de datos.
- Antes de una migración con impacto, explica el SQL y sus consecuencias al propietario.
- Usa bases de prueba aisladas. No borres volúmenes Docker existentes ni reinicies bases con datos del usuario.
- Verifica autenticación y autorización en backend; ocultar controles en frontend no es una medida de seguridad.
- Si una función depende de autenticación todavía no implementada, informa la limitación y no la presentes como segura para múltiples usuarios.

## 10. Stack del proyecto

- Frontend: React + TypeScript + Tailwind + Vite.
- Backend: Node.js + Express + TypeScript.
- Arquitectura: cliente-servidor mediante API REST/JSON; arquitectura backend en capas.
- Base de datos: PostgreSQL.
- Pruebas: Vitest/Jest, pruebas HTTP/integración y Playwright para E2E.
- Entorno: Docker Compose.
- CI/despliegue: revisar el estado real del repositorio y la documentación; no asumir que están completos.

## 11. Estado y hoja de ruta

No mantengas una hoja de ruta duplicada o desactualizada dentro de este archivo. El estado oficial de los módulos está en:

- `docs/producto/PROJECT_CONTEXT.md`
- `docs/producto/PLAN-REDISENO.md`
- `README.md`
- `docs/colaboracion/BITACORA.md`

Al terminar un hito, actualiza el documento de estado que corresponda dentro de tu área y en el mismo PR, siempre que no implique editar simultáneamente un archivo compartido. Si hay riesgo de conflicto, registra el cambio propuesto en la bitácora y solicita coordinación.

## 12. Primera acción al abrir una sesión

No empieces a programar inmediatamente. Primero:

1. Confirma la ruta actual, la rama y el estado de Git.
2. Identifica si eres Frontend o Backend según la tabla de worktrees.
3. Lee `AGENT_RULES.md`, `BITACORA.md`, `PROJECT_CONTEXT.md`, `PLAN-REDISENO.md` y el contrato API.
4. Revisa los cambios recientes de tu área y detecta si hay cambios integrados en `develop` que todavía no estén en tu rama.
5. Resume el estado actual de tu módulo, los bloqueos y la siguiente tarea lógica de tu área.
6. Espera la confirmación del propietario antes de implementar.

**Recuerda:** puedes tener dos sesiones de Claude Code trabajando en paralelo, pero son dos espacios de trabajo separados. Mantén los límites de responsabilidad, coordina los contratos y deja que el propietario controle las integraciones.
