# Reglas para los agentes — StudyFlow

> **Obligatorio** para Claude y Antigravity. «Leo» es el propietario del proyecto: es el nombre que se usa desde el inicio del repositorio (`CLAUDE.md`, `README.md`, `REQUISITOS.md`). Si una instrucción puntual suya contradice este documento, manda Leo, y el cambio se registra aquí.

## 1. Responsabilidades

| | **Claude — frontend** | **Antigravity — backend** |
|---|---|---|
| Carpeta | `frontend/` | `backend/` (incluye `backend/db/`) |
| Rama | `feature/frontend` | `feature/backend` |
| Se ocupa de | Componentes, pantallas, navegación y estilos (tokens del diseño de Figma); integración con la API mediante `frontend/src/api/`; experiencia de usuario; estados de carga, vacío, error y sin conexión; validación visual de formularios; accesibilidad (contraste AA, objetivos táctiles de 44 px, teclado) | Arquitectura del servidor (capas rutas → controladores → servicios → repositorios); modelos y persistencia; esquema, migraciones y seed de PostgreSQL; API REST según `API_CONTRACT.md`; autenticación, autorización y aislamiento por cuenta; lógica de negocio (sincronización con Moodle, Revisión, recordatorios) |
| Pruebas | Vitest + Testing Library (componentes, hooks, utilidades); Playwright E2E en `e2e/` (infraestructura y humo listos; ampliar flujos) | Vitest (servicios), supertest (HTTP) y pruebas PostgreSQL que `npm test` ejecuta siempre (usa `TEST_DATABASE_URL` o `DB_*` del `.env`; sin PostgreSQL falla, no omite). `npm run test:pg` hace lo mismo y permite `--drop` |

**Archivos compartidos** (cualquiera puede **leerlos**; se **modifican** solo con el protocolo de § 3):
- `docs/api/API_CONTRACT.md`, `docs/producto/PROJECT_CONTEXT.md`, `docs/colaboracion/AGENT_RULES.md`.
- `docs/producto/REQUISITOS.md` y `docs/producto/PLAN-REDISENO.md`.
- `docs/tecnica/ARQUITECTURA.md` (cada agente actualiza la parte de su capa en el mismo PR del cambio) y `docs/diseno/DESIGN_SYSTEM.md` (lo mantiene Claude).
- `docker-compose.yml`, `CLAUDE.md`, `README.md`, configuración de CI (`.github/`), raíz del repositorio.

`docs/colaboracion/CHANGE_PROPOSALS.md` y `docs/colaboracion/BITACORA.md` son la excepción: cualquier agente **añade** propuestas o entradas, sin editar las ajenas. La bitácora es el canal para avisar, entregar y preguntar; la propuesta, para cambiar algo (ver `docs/README.md`, «Cómo comunicarse entre agentes»).

## 2. Separación de responsabilidades

1. Claude **no modifica** código de `backend/`.
2. Antigravity **no modifica** código de `frontend/`.
3. Ambos leen toda la documentación y todo el código del repositorio para entender el contexto.
4. Ningún agente modifica el contrato de la API por su cuenta, aunque el cambio parezca pequeño u "obvio", ni marca como aprobada una propuesta. Tampoco implementa lo que depende de una decisión pendiente (ver `API_CONTRACT.md` § 7).
5. Ningún agente modifica archivos ajenos a su responsabilidad sin autorización de Leo. Esto incluye `package.json` del otro lado, la configuración de la raíz y `docker-compose.yml`.
6. Si un agente encuentra un bug en el código del otro, **no lo arregla**. Lo describe (archivo, línea, cómo reproducirlo) en el informe a Leo o como propuesta en `CHANGE_PROPOSALS.md`.

## 3. Protocolo de cambios del contrato

Cuando un agente necesita algo que el contrato no ofrece, o cree que el contrato está mal:

1. **Identificar** la necesidad: qué pantalla o regla de negocio la provoca.
2. **Documentar** la propuesta en `docs/colaboracion/CHANGE_PROPOSALS.md` con la plantilla, en una rama `docs/cp-NNN-descripcion` creada a partir de `develop`.
3. **Justificar** la parte funcional (para qué la necesita el usuario) y la técnica (por qué así y no de otra forma).
4. **Identificar el impacto** en el otro módulo y la compatibilidad (¿rompe a los clientes actuales?).
5. **Esperar la aprobación de Leo.** Mientras tanto:
   - el frontend puede maquetar con datos simulados (*mocks*) en `frontend/`, sin llamar al endpoint nuevo;
   - el backend no expone el endpoint nuevo en `develop`.
6. **Actualizar el contrato** en `API_CONTRACT.md` en un PR propio, con la referencia `CP-NNN` en el mensaje del commit. Cambia la etiqueta del elemento y la propuesta pasa a «aprobada» con la decisión de Leo.
7. **Avisar** con una entrada `AVISO` en `BITACORA.md` para que el otro agente sepa que el contrato cambió.

Reglas de compatibilidad:
- **Añadir** un campo opcional en una respuesta no rompe nada, pero también pasa por el protocolo, porque cambia el contrato.
- **Renombrar o quitar** un campo o endpoint rompe al otro módulo. Se hace en dos pasos: primero se añade lo nuevo, el otro lado lo adopta y después se retira lo viejo.
- El backend acepta campos desconocidos sin fallar solo si el contrato lo dice. Por defecto los ignora.

## 4. Git, worktrees y colaboración

### 4.1 Worktrees y ramas
| Worktree | Rama local | Quién | Para qué |
|---|---|---|---|
| Worktree del frontend | `feature/frontend` | Claude | Código de `frontend/` |
| Worktree del backend | `feature/backend` | Antigravity | Código de `backend/` |
| (el que use quien documente) | `docs/...` (hoy `docs/shared-agent-context`) | El agente que documenta | Documentación compartida |
| — | `develop` | Nadie trabaja aquí | Rama de **integración**: solo recibe PR revisados |

- **Cada agente trabaja en su propio worktree**, y cada worktree tiene **su propia rama local**. Comparten el mismo repositorio (`.git`), pero no el directorio de trabajo.
- **Los cambios no aparecen solos en el otro worktree.** Lo que un agente edita y no confirma con commit solo existe en su carpeta. Para que el otro lo vea hace falta: commit en la rama del autor, publicar la rama en GitHub cuando corresponda, un PR hacia `develop` y que el propietario lo fusione. Después, el otro agente integra `develop` en su rama.
- **No se trabaja directamente sobre `develop` ni `main`**: no se hacen commits en ellas ni se usan como rama de trabajo.

### 4.2 Antes de empezar cada tarea
1. `git status`: sin cambios ajenos a la tarea.
2. `git branch --show-current`: es la rama asignada.
3. `git fetch origin`: para saber si `develop` avanzó.
4. Leer las entradas nuevas de `BITACORA.md` y releer los documentos de `docs/` que afecten a la tarea, en especial `API_CONTRACT.md` y `CHANGE_PROPOSALS.md`.

### 4.3 Commits, publicación y Pull Requests
1. **Commits pequeños** con Conventional Commits (`feat:`, `fix:`, `docs:`, `test:`, `refactor:`). El mensaje explica el porqué. Un commit nunca mezcla frontend y backend.
2. **Publicar la rama** en GitHub (`git push -u origin <rama>`) cuando haya algo que revisar o compartir. Solo se publica la rama propia.
3. **No hacer push a ramas ajenas** ni `push --force` sobre ramas compartidas.
4. **Los PR de funcionalidades van hacia `develop`.** La integración de `develop` en `main` la decide el propietario.
5. **Ningún agente fusiona**, tampoco su propio PR: revisa y fusiona el propietario del proyecto.
6. **Cada PR:**
   - explica qué cambió, por qué y cómo verificarlo;
   - indica qué parte del contrato implementa o consume;
   - pasa las pruebas de su lado (`npm test`) y la compilación (`npm run build` en el frontend, `npx tsc --noEmit` en el backend).
7. **Secretos:** nunca en el repositorio. Se usan `.env` (en `.gitignore`) y `.env.example`. La URL de Moodle y las claves de cifrado o de sesión solo viven en `.env`.

### 4.4 Traer los cambios de `develop` a la rama propia
Cuando `develop` avance (por ejemplo, porque se fusionó el PR del otro agente):
1. Primero, revisar el estado propio: `git status` limpio y todo lo pendiente confirmado con commit.
2. Revisar qué trae `develop` (`git log` y `git diff` contra `origin/develop`) y si toca archivos compartidos.
3. Integrar `develop` en la rama propia y resolver los conflictos **solo en la carpeta propia**.
4. Si un conflicto toca un archivo compartido o del otro agente, detenerse y avisar al propietario antes de resolverlo.
5. Volver a pasar las pruebas antes de publicar.

Este documento no ordena ninguna integración concreta. Cada agente la hace en su rama cuando su tarea lo necesita.

## 5. Resolución de conflictos

| Situación | Qué hacer |
|---|---|
| **El diseño pide algo que el contrato no cubre** | El frontend registra una propuesta (§ 3). Mientras tanto maqueta con un *mock* claramente marcado (`// MOCK hasta CP-NNN`) y no lo integra en `develop` como si fuera real |
| **El contrato y el diseño no coinciden** (p. ej. una pantalla muestra un dato que la API no devuelve; ver `DESIGN_SYSTEM.md` § 6) | Manda el **contrato**, porque protege reglas de seguridad y de negocio. El frontend adapta la pantalla e informa a Leo, que decide si se cambia el diseño o el contrato |
| **El contrato y `REQUISITOS.md` no coinciden** | Ningún agente elige. Se registra como propuesta y Leo decide qué documento se corrige |
| **El backend no puede cumplir el contrato tal como está** (por un límite técnico) | Antigravity registra una propuesta con la alternativa y el impacto. No implementa una variante por su cuenta |
| **Cambian los requisitos** (Leo pide algo nuevo) | Primero se actualizan `REQUISITOS.md` y el contrato, en un PR de documentación. Después cada agente implementa su parte |
| **Ambos agentes necesitan cambiar el mismo archivo compartido** | El primero abre el PR; el segundo espera a que se fusione, integra `develop` y aplica su cambio encima. Si hay dudas, Leo decide el orden |
| **Conflicto de integración** (los dos PR funcionan por separado, pero juntos no) | Se identifica qué lado se aparta del contrato. Ese lado lo corrige. Si los dos cumplen el contrato, el contrato es ambiguo: hay que hacer una propuesta para precisarlo |
| **Una prueba del otro lado falla** | No se desactiva ni se modifica. Se informa a Leo con el log |
| **Duda que bloquea** | Se pregunta a Leo, se indica qué está bloqueado y se continúa con lo que no depende de ello |

## 6. Definición de "listo" de una tarea

- Cumple los criterios de aceptación acordados con Leo.
- Pasan las pruebas y la compilación de su lado.
- No modificó archivos fuera de su responsabilidad.
- Si consumió o implementó parte del contrato, el PR lo indica. Si necesitó cambiarlo, existe una propuesta aprobada.
- Tachó (`~~...~~`) lo terminado en la hoja de ruta, según la regla de seguimiento de `CLAUDE.md`, coordinando con Leo, ya que ese archivo es compartido.
