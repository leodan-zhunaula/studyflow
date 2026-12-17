# Plan: llevar el rediseño de Figma (v0.4) al código

Documento vivo. Compara lo que existe hoy en `develop` con lo que piden las pantallas del diseño en Figma (01-53) y ordena el trabajo en hitos verticales y secuenciales: backend primero; frontend después de integrar su API.

Fuentes:
- Reglas de negocio: `docs/producto/REQUISITOS.md` («Reglas v0.4»).
- Contrato entre frontend y backend: `docs/api/API_CONTRACT.md`.
- Reparto y flujo de trabajo: `docs/colaboracion/AGENT_RULES.md`.
- Diseño: archivo de Figma «StudyFlow», con las páginas Pantallas, Componentes, Fundamentos y Evaluación.

Etiquetas: `IMPLEMENTADO` (está en el código de `develop`), `NUEVO` (lo pide el rediseño), `PENDIENTE` (necesita definición o aprobación).

## 1. Estado actual (verificado en `develop`)

| Área | Backend (API) | Frontend | Lo que falta frente al diseño |
|---|---|---|---|
| Tareas: CRUD, completar, vistas, búsqueda y filtros | `IMPLEMENTADO`: API REST con repositorios en memoria y PostgreSQL | `IMPLEMENTADO`: tablero, lista, calendario e inicio | Verificar integración con PostgreSQL y navegador; automatizar E2E |
| Materias y tareas sin materia, con fecha/hora opcionales | `IMPLEMENTADO` | `IMPLEMENTADO` | Ninguna para el flujo base |
| Borrar materia: fusionar, reasignar, dejar sin materia y reglas Moodle | `IMPLEMENTADO`: CRUD y reglas por curso | `IMPLEMENTADO`: pantalla 27 conectada | Ninguna para el flujo base |
| Moodle y Revisión v0.4 | `IMPLEMENTADO`: conexión cifrada, sync, cursos y `/review`; rutas del archivo v0.2 siguen obsoletas | `IMPLEMENTADO`: resumen y subpestañas principales | `syncOnOpen` se guarda pero no sincroniza al abrir; cerrar CP-006 cuando backend retire compatibilidad antigua |
| «Mis cambios» (pantalla 26) | `IMPLEMENTADO` (backend, 2026-12-17): historial por versiones (máx. 10), `hasLocalChanges`, `GET /tasks/:id/changes` y `POST /tasks/:id/revert`, con memoria y PostgreSQL | `PARCIAL`: vista con datos de ejemplo hasta apagar `PENDING.taskChanges` | Frontend: conectar la pantalla 26 |
| Ajustes generales y conexión con Moodle | `IMPLEMENTADO`: `GET/PUT /settings`, conexión segura y estado Moodle | `IMPLEMENTADO`: preferencias generales y de sincronización; algunas opciones aún no producen comportamiento | Recordatorio por tarea aún no se persiste |
| Notificaciones y recordatorios en la app | `NUEVO`: sin API ni generación/almacenamiento de notificaciones | `PARCIAL`: centro con datos de ejemplo; el recordatorio por tarea solo se selecciona | Hito 6; requiere campo `Task.reminders` y rutas acordadas en el contrato |
| Cuentas y sesiones | `NUEVO`: hoy se usa `DEFAULT_USER_ID`; no hay auth/sesión | `NUEVO`: pantallas de cuenta no implementadas | Antes de admitir múltiples estudiantes |
| Documentos PDF y asistente IA | `PENDIENTE`: contrato y proveedor por definir | `PARCIAL`: pantallas demo | Fuera del siguiente hito |
| Móvil, estados y despliegue | API no requiere cambios para los estados visuales | Estados principales implementados; revisión móvil a 390 px incompleta | Completar QA visual y E2E (infraestructura Playwright lista en `e2e/`; faltan los flujos, ver Q-16) |
| PostgreSQL y Docker Compose | `IMPLEMENTADO`: migraciones automáticas al iniciar | `IMPLEMENTADO`: Vite proxy y nginx proxy | La prueba en vivo de esta auditoría no pudo ejecutarse; requiere Docker/PostgreSQL accesible |

## 2. Estado por área

### A. Tareas y materias
CRUD, tareas sin materia, hora opcional, prioridad, tablero, lista, calendario e inicio están implementados en ambas capas. Borrar una materia con fusión, reasignación, o dejarla sin materia también está integrado. `autoPriority` se guarda, pero todavía no se aplica al crear tareas.

### B. Moodle y Revisión
La conexión cifrada, importación, zona horaria, reglas por curso y tipos actuales de Revisión están implementados en backend; las pantallas principales usan la API real. El archivo v0.2 ya no se usa desde frontend, aunque sus rutas backend siguen obsoletas. `syncOnOpen` se guarda, pero todavía no inicia una sincronización al abrir.

### C. Ajustes, notificaciones y recordatorios
Los ajustes generales y de sincronización se guardan. Notificaciones y sus endpoints no están implementados; el centro usa datos demo. El editor permite elegir recordatorio por tarea, pero no lo persiste porque `Task.reminders` aún no está implementado en la API.

### D. Cuenta y seguridad
La API todavía usa `DEFAULT_USER_ID`; no existen registro, inicio/cierre de sesión ni sesiones autenticadas. Las pantallas de cuenta tampoco están implementadas. Esto debe resolverse antes de admitir varios estudiantes.

### E. Mis cambios
La pantalla 26 tiene una maqueta con datos demo. Backend no tiene persistencia `TaskChange`, `hasLocalChanges` ni endpoints de historial y reversión. Es el siguiente hito vertical y está detallado en § 4.

### F. Móvil y funciones futuras
Los estados principales y el cajón móvil existen, pero falta revisar la experiencia a 390 px y completar pantallas móviles. Documentos PDF y asistente IA siguen fuera del MVP, sin contrato ni proveedor decidido.

## 3. Estrategia: un flujo vertical cada vez

Cada hito termina integrado antes de empezar el siguiente. Las ramas siguen separadas por responsabilidad; el orden dentro de un hito es secuencial para evitar que el frontend dependa de una API que aún no existe.

1. **Cerrar contrato y decisiones.** Leo aprueba el alcance y resuelve las preguntas abiertas que bloqueen el comportamiento. Ningún agente inventa rutas ni semántica.
2. **Backend primero.** Antigravity implementa migraciones, servicios, rutas y pruebas de su capa; abre PR a `develop`. No se empieza la implementación dependiente del frontend hasta integrar ese PR.
3. **Sincronización del propietario.** Tras integrar backend, Leo actualiza el worktree frontend. Los agentes no sincronizan ramas ajenas.
4. **Frontend después.** Claude integra la API disponible, elimina el mock/demo de ese flujo, cubre estados y pruebas; abre su PR a `develop`.
5. **Cierre vertical.** Leo sincroniza ambos worktrees y ejecuta la verificación integrada con PostgreSQL y navegador. Se actualizan contrato, bitácora y estado del producto; entonces se abre el siguiente hito.

Si el contrato resulta insuficiente o ambiguo, se sigue el protocolo de `AGENT_RULES.md` § 3. No se implementa el supuesto mientras la decisión esté abierta.

## 4. Hitos

El núcleo de los hitos 0-4 está integrado en `develop`; algunas funciones de esos hitos siguen pendientes, como se detalla en § 1. El hito 5 es el siguiente y se ejecuta en etapas secuenciales; no iniciar el hito 6 hasta verificarlo de extremo a extremo.

| # | Hito | Backend (Antigravity) | Frontend (Claude) | Criterio de cierre |
|---|---|---|---|---|
| 0-4 | **Base, tareas, ajustes, Moodle y Revisión** | Núcleo integrado; quedan funciones parciales y rutas CP-006 obsoletas | Flujos principales reales | Estado recogido en § 1; integración en vivo aún debe repetirse con PostgreSQL y navegador |
| 5A | **Mis cambios — API y persistencia** | Crear persistencia/migración de `TaskChange`; registrar cambios locales y versiones Moodle según contrato; `hasLocalChanges`; implementar `GET /tasks/:id/changes` y `POST /tasks/:id/revert`; conservar hasta 10 versiones por tarea; al completar o borrar la tarea, eliminar historial; al desvincularla, conservarlo. Probar permisos, límite, limpieza, persistencia y reversión | Espera a que el PR backend se integre | El contrato, migración y pruebas backend pasan en memoria y PostgreSQL |
| 5B | **Mis cambios — interfaz** | API ya integrada en `develop` | Reemplazar los datos demo de la vista 26 por historial real; un control restaura juntos todos los campos con cambios locales a sus últimos valores propios; refrescar la tarea; cubrir carga, vacío, error y éxito | La edición de tarea Moodle aparece tras recargar; la reversión conjunta se conserva al recargar; no se usa mock |
| 5C | **Mis cambios — integración** | Atiende defectos de su capa | Atiende defectos de su capa | Prueba del flujo completo frontend → API → PostgreSQL; ambos agentes registran evidencia y el propietario cierra el hito |
| 6 | **Notificaciones y recordatorios en la app** | Acordar generación/almacenamiento; implementar `Task.reminders`, notificaciones y sus endpoints | Conectar el centro y los recordatorios por tarea; retirar datos demo | Un recordatorio y un aviso de sincronización se ven y pueden marcarse como leídos |
| 7 | **Autenticación** (hito 10 de la hoja de ruta) | Registro, sesión segura, contraseña, exportación/borrado y protección de rutas | Inicio/registro, expiración, perfil y seguridad (17, 18, 29-32) | Una cuenta no puede leer ni modificar datos de otra; requisito antes de admitir varios estudiantes |

Documentos (05) y Asistente IA (06) siguen fuera de este plan hasta que existan los hitos 11 y 12 de la hoja de ruta.

## 5. Decisión técnica (ya implementada): cómo se guarda la hora

`IMPLEMENTADO` en el PR #14. La hora se guarda en **dos columnas**: `due_date DATE` y `due_time TIME` (opcional). Un `CHECK` impide guardar una hora sin fecha.

- **Por qué no `due_at TIMESTAMPTZ`:** un instante exacto obliga a decidir la zona horaria al guardar. «Sin hora» se convertiría en un 23:59 inventado que habría que distinguir de un 23:59 real, y las tareas de Moodle sin hora se moverían de día según la zona.
- **Con dos columnas:** «vence al final del día» es `due_time IS NULL` y la fecha nunca cambia de día. La zona horaria del estudiante (D-03, aprobado) se aplicará al calcular «vencida» y al enviar recordatorios.
- **Coste:** para ordenar por vencimiento hay que usar las dos columnas (`ORDER BY due_date, due_time NULLS LAST`).
