# Plan: llevar el rediseño de Figma (v0.4) al código

Documento vivo. Compara lo que la API ofrece hoy con lo que piden las pantallas del diseño en Figma (01–53) y ordena el trabajo en hitos pequeños. **Primero la API, después el frontend**: así cada pantalla nueva se conecta a endpoints que ya existen y están probados.

Reglas de negocio: `docs/REQUISITOS.md` («Reglas v0.4»). Diseño: archivo de Figma «StudyFlow» (páginas Pantallas, Componentes, Fundamentos y Evaluación).

## 1. Qué hay hoy en la API

| Área | Endpoints | Limitaciones frente al diseño |
|---|---|---|
| Tareas | `GET/POST /api/tasks`, `GET/PUT/DELETE /api/tasks/:id`, `PATCH /:id/toggle`, `PATCH /reassign-subject` | La materia es obligatoria y la fecha no tiene hora |
| Archivo de Moodle (v0.2) | `GET /api/tasks/archived`, `POST /:id/confirm` | Plazo fijo de 2 días; no hay subpestañas de Revisión |
| Materias | CRUD en `/api/subjects` | `DELETE` responde `409` si la materia tiene tareas; no se puede fusionar ni dejar sin materia |
| Moodle | `GET /api/moodle/status`, `POST /api/moodle/sync` | La URL y los nombres de curso viven en `.env`; no hay duplicados por huella ni «Mis cambios» |
| Cuentas | — | No hay usuarios, `user_id` ni sesión |
| Ajustes, notificaciones y recordatorios | — | No existen |

## 2. Qué pide el diseño (por área)

### A. Tareas — pantallas 04, 10, 11, 33, 34 y 44
- Solo el **título** es obligatorio. La materia es opcional: **«Sin materia»**, con filtro propio.
- La **hora de entrega** es opcional (11 «Elegir día y hora»). Sin hora, la tarea vence al final del día. Una hora sin fecha no está permitida (33).
- Prioridad Media por defecto (ya existe). El toggle «Calcular prioridad por cercanía» va en Ajustes (hito 3).

### B. Materias — pantallas 12, 16 y 27
- Borrar una materia con tareas: **Fusionar** (mover sus tareas a otra y borrarla), **Reasignar tarea por tarea** (ya se puede con `PUT /api/tasks/:id`), **Dejar sin materia** o Cancelar.
- Si la materia vino de Moodle: recordar su código de curso y qué hacer en las próximas sincronizaciones (hito 4).

### C. Cuentas — pantallas 17, 18 y 29–32
- `user_id` en todas las tablas. Registro, inicio de sesión, cierre de sesión, sesión expirada (`401`), cambio de contraseña.
- **Borrar todos mis datos** pidiendo la contraseña (18) y exportar antes en JSON.

### D. Ajustes — pantallas 14, 15, 19, 20, 21 y 28
- Ajustes guardados por cuenta: sincronizar al abrir la app, modo de «Ya no está en Moodle» (mantener o borrar a los N días, N ≥ 3), prioridad por cercanía, notificaciones (solo dentro o también fuera de la app) y modo de recordatorio (hora específica o ventana horaria).
- El tema y el acento pueden quedarse en el navegador (`localStorage`): no son datos personales que deban viajar entre dispositivos todavía.

### E. Conexión con Moodle — pantallas 14, 21, 36 y 37
- La URL del calendario se guarda **cifrada** y es de solo escritura: `PUT` para guardarla, `POST …/test` para probarla y `DELETE` para desconectar. **Ningún endpoint la devuelve.**
- El estado devuelve `configured`, el dominio, la última sincronización y el último error (37).
- Los nombres por código de curso pasan de `.env` a la BD.

### F. Sincronización y Revisión — pantallas 07, 22–26, 38–40, 42, 43, 45 y 47
- Filtro de duplicados: UID, **huella exacta** (título normalizado + materia + fecha) y **similitud ≥ 80 %** (`pg_trgm`).
- Revisión con subpestañas y contador: Ya no está en Moodle, Posible duplicado, Cambió en Moodle, Materias y Volvió a Moodle, cada una con sus acciones.
- **Mis cambios** (26): copia de lo último que envió Moodle e historial de cambios del estudiante, con «Volver a mi versión».
- Una completada sigue completada aunque Moodle la cambie: llega a «Cambió en Moodle» con un aviso.
- Borrado automático opcional (N ≥ 3 días) solo para «Ya no está en Moodle».
- El resumen ya devuelve `dismissed` y `subjectsCreated`, que el diseño muestra.

### G. Notificaciones y recordatorios — pantallas 20, 35 y 41
- Recordatorio por tarea (35) y centro de notificaciones con leídas y no leídas (41).
- Por ahora solo dentro de la app. Los recordatorios fuera de la app necesitan un proceso en segundo plano: se dejan para después del despliegue.

### H. Estados de página — pantallas 48–51
Son del frontend (vacío, sin resultados, cargando y sin conexión). La API ya da lo necesario: `GET /api/health` y errores con mensaje claro.

## 3. Hitos propuestos (en este orden)

Cada hito va en su propio PR. Leo escribe una parte de cada hito (indicada abajo) y revisa el PR antes del siguiente.

| # | Hito | Por qué en este orden | Parte de Leo (propuesta) |
|---|---|---|---|
| 1 | **Tareas v0.4:** materia opcional («Sin materia»), hora opcional, fusionar o dejar sin materia al borrar una materia | No depende de nada y desbloquea las pantallas de tareas y materias | Prueba de integración de «crear con solo el título» |
| 2 | **Preparar cuentas:** tabla `users`, `user_id` en todas las tablas y un usuario por defecto mientras no haya inicio de sesión | Las tablas nuevas (ajustes, revisión, notificaciones) nacen ya con `user_id` y no hay que migrarlas después | Consulta SQL que comprueba que ninguna fila quedó sin `user_id` |
| 3 | **Ajustes por cuenta y conexión con Moodle:** `GET/PUT /api/settings`, URL cifrada, probar conexión y nombres de curso en BD | Revisión y borrado automático leen estos ajustes | Validación de N ≥ 3 días en el servicio de ajustes |
| 4 | **Revisión v0.4:** tabla de elementos de revisión, huella, similitud, Volvió a Moodle, completadas que cambian y borrado automático | Es el núcleo del rediseño de Moodle; usa ajustes y `user_id` | Normalizar el título para la huella (función pura y sus pruebas) |
| 5 | **Mis cambios:** copia de Moodle e historial con «Volver a mi versión» | Depende de que Revisión detecte los cambios de Moodle | Prueba de «Volver a mi versión» |
| 6 | **Notificaciones y recordatorios dentro de la app** | Usa la hora de entrega del hito 1 y los ajustes del hito 3 | Consulta de recordatorios pendientes |
| 7 | **Autenticación (hito 10 de la hoja de ruta):** registro, sesión con cookie `httpOnly`, contraseña con bcrypt, borrar mis datos con contraseña y exportar | Es el último paso de la API; antes de exponer datos personales | Prueba de «una cuenta no ve las tareas de otra» (404) |
| 8 | **Frontend del rediseño:** tokens de Figma en Tailwind v4, componentes y pantallas por bloques | La API ya está completa y probada | Un componente (por ejemplo, Badge) |

## 4. Decisión técnica del hito 1: cómo guardar la hora

Se guarda como **dos columnas**: `due_date DATE` (ya existe) y `due_time TIME` (nueva, opcional), más un `CHECK` que impide una hora sin fecha.

- **Por qué no `due_at TIMESTAMPTZ`:** un instante exacto obliga a decidir la zona horaria al guardar. «Sin hora» se convertiría en un 23:59 inventado que habría que distinguir de un 23:59 real, y las tareas de Moodle sin hora se moverían de día según la zona.
- **Con dos columnas:** «vence al final del día» es simplemente `due_time IS NULL`, y la fecha nunca cambia de día. Cuando haya cuentas, la zona horaria será un ajuste del usuario y se aplicará al calcular «vencida» o al enviar recordatorios.
- **Coste:** para ordenar por vencimiento hay que usar las dos columnas (`ORDER BY due_date, due_time NULLS LAST`).
