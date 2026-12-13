# Reglas para los agentes — StudyFlow

> **Obligatorio** para Claude y Antigravity. Si una instrucción puntual de Leo contradice este documento, manda Leo, y el cambio se registra aquí.

## 1. Responsabilidades

| | **Claude — frontend** | **Antigravity — backend** |
|---|---|---|
| Carpeta | `frontend/` | `backend/` (incluye `backend/db/`) |
| Rama | `feature/frontend` | `feature/backend` |
| Se ocupa de | Componentes, pantallas, navegación y estilos (tokens del diseño de Figma); integración con la API mediante `frontend/src/api/`; experiencia de usuario; estados de carga, vacío, error y sin conexión; validación visual de formularios; accesibilidad (contraste AA, objetivos táctiles de 44 px, teclado) | Arquitectura del servidor (capas rutas → controladores → servicios → repositorios); modelos y persistencia; esquema, migraciones y seed de PostgreSQL; API REST según `API_CONTRACT.md`; autenticación, autorización y aislamiento por cuenta; lógica de negocio (sincronización con Moodle, Revisión, recordatorios) |
| Pruebas | Vitest + Testing Library (componentes, hooks, utilidades); Playwright cuando llegue el E2E | Vitest (servicios) y supertest (HTTP). Pruebas contra PostgreSQL con `TEST_DATABASE_URL` |

**Archivos compartidos** (cualquiera puede **leerlos**; se **modifican** solo con el protocolo de § 3):
- `docs/API_CONTRACT.md`, `docs/PROJECT_CONTEXT.md`, `docs/AGENT_RULES.md`.
- `docs/REQUISITOS.md` y `docs/PLAN-REDISENO.md`.
- `docker-compose.yml`, `CLAUDE.md`, `README.md`, configuración de CI (`.github/`), raíz del repositorio.

`docs/CHANGE_PROPOSALS.md` es la excepción: cualquier agente **añade** propuestas al final, sin editar las ajenas.

## 2. Separación de responsabilidades

1. Claude **no modifica** código de `backend/`.
2. Antigravity **no modifica** código de `frontend/`.
3. Ambos leen toda la documentación y todo el código del repositorio para entender el contexto.
4. Ningún agente modifica el contrato de la API por su cuenta, aunque el cambio parezca pequeño o "obvio".
5. Ningún agente modifica archivos ajenos a su responsabilidad sin autorización de Leo. Esto incluye `package.json` del otro lado, la configuración de la raíz y `docker-compose.yml`.
6. Si un agente encuentra un bug en el código del otro, **no lo arregla**. Lo describe (archivo, línea, cómo reproducirlo) en el informe a Leo o como propuesta en `CHANGE_PROPOSALS.md`.

## 3. Protocolo de cambios del contrato

Cuando un agente necesita algo que el contrato no ofrece, o cree que el contrato está mal:

1. **Identificar** la necesidad: qué pantalla o regla de negocio la provoca.
2. **Documentar** la propuesta en `docs/CHANGE_PROPOSALS.md` con la plantilla, en una rama `docs/cp-NNN-descripcion` partiendo de `develop`.
3. **Justificar** la parte funcional (para qué la necesita el usuario) y la técnica (por qué así y no de otra forma).
4. **Identificar el impacto** en el otro módulo y la compatibilidad (¿rompe a los clientes actuales?).
5. **Esperar la aprobación de Leo.** Mientras tanto:
   - el frontend puede maquetar con datos simulados (*mocks*) en `frontend/`, sin llamar al endpoint nuevo;
   - el backend no expone el endpoint nuevo en `develop`.
6. **Actualizar el contrato** en `API_CONTRACT.md` en un PR propio, con la referencia `CP-NNN` en el mensaje del commit. Cambia la etiqueta del elemento y la propuesta pasa a «aprobada» con la decisión de Leo.

Reglas de compatibilidad:
- **Añadir** un campo opcional en una respuesta no rompe nada, pero también pasa por el protocolo, porque cambia el contrato.
- **Renombrar o quitar** un campo o endpoint rompe al otro módulo. Se hace en dos pasos: primero se añade lo nuevo, el otro lado lo adopta y después se retira lo viejo.
- El backend acepta campos desconocidos sin fallar solo si el contrato lo dice. Por defecto los ignora.

## 4. Git y colaboración

1. **Antes de empezar cada tarea:**
   - `git status` limpio;
   - `git branch --show-current` es la rama asignada;
   - `git fetch origin develop` para ver si `develop` avanzó;
   - releer los documentos de `docs/` que afecten a la tarea.
2. Cada agente trabaja solo en **su worktree y su rama**. Para documentación compartida, usa ramas `docs/...` desde `develop`.
3. **Commits pequeños** con Conventional Commits (`feat:`, `fix:`, `docs:`, `test:`, `refactor:`). El mensaje describe el porqué. Un commit no mezcla frontend y backend.
4. **No hacer push a ramas ajenas.** No hacer `push --force` sobre ramas compartidas.
5. **Ningún agente fusiona en `main` ni en `develop`.** Toda integración va por Pull Request hacia `develop`, y Leo revisa y fusiona. `develop` → `main` también lo fusiona Leo.
6. **Mantener la rama al día:** cuando `develop` avanza, el agente integra `develop` en su rama (`git merge origin/develop`) y resuelve los conflictos **en su propia carpeta**. Si un conflicto toca un archivo compartido o del otro agente, se detiene y avisa a Leo.
7. **Cada PR:**
   - explica qué cambió, por qué y cómo verificarlo;
   - indica qué parte del contrato implementa o consume;
   - pasa las pruebas de su lado (`npm test`) y la compilación (`npm run build` en el frontend, `npx tsc --noEmit` en el backend).
8. **Secretos:** nunca en el repositorio. Se usan `.env` (en `.gitignore`) y `.env.example`. La URL de Moodle y las claves de cifrado o de sesión solo viven en `.env`.

## 5. Resolución de conflictos

| Situación | Qué hacer |
|---|---|
| **El diseño pide algo que el contrato no cubre** | El frontend registra una propuesta (§ 3). Mientras tanto maqueta con un *mock* claramente marcado (`// MOCK hasta CP-NNN`) y no lo integra en `develop` como si fuera real |
| **El contrato y el diseño no coinciden** (p. ej. la pantalla 14 muestra la URL enmascarada y el contrato no la devuelve) | Manda el **contrato**, porque protege reglas de seguridad y de negocio. El frontend adapta la pantalla e informa a Leo, que decide si se cambia el diseño o el contrato |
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
