# Moodle › Resumen y Revisión — cómo está construido en el frontend (hito 4, parte frontend)

> Escrito por la sesión Frontend (2026-12-14). Sirve a Leo (para entender y revisar), a la sesión Backend (para saber cómo se consume su API) y a la sesión Frontend futura (para continuar). Contrato: [`API_CONTRACT.md`](../api/API_CONTRACT.md) §§ 2.1, 2.5, 2.6, 3.5, 3.6.

## 1. Estado (distinguiendo lo hecho de lo pendiente)

| Pantalla Figma | Qué es | Estado |
|---|---|---|
| 07 | Moodle › Resumen (conectado) | **Implementada y probada** contra la API real |
| 36 / 37 | Resumen sin configurar / con error | **Implementadas**; probadas con pruebas de componente (no manualmente contra un fallo real de Moodle) |
| 22 | Revisión › Ya no está en Moodle (`missing`) | **Implementada y probada** con API real |
| 23 | Revisión › Posible duplicado (`duplicate`) | **Implementada y probada** con API real |
| 24 | Revisión › Cambió en Moodle (`changed`) | **Implementada y probada** con API real |
| `returned` (39 en Figma) | «Volvió a Moodle» | **Implementada y probada** (ver discrepancia § 5) |
| 38 / 40 | Aviso de borrado en < 24 h / «Todo revisado» | **Implementadas** (pruebas de componente) |
| 25 | Revisión › Materias (`subject`) | **Implementada con datos reales** (2026-12-14, tras integrar el hito 4 del backend): `rename` (con color), `merge` y `keepSeparate`. Verificada en Chrome contra el backend real |
| 27 | Borrar materia con tareas | Primera pregunta como antes; **segunda pregunta** (materia de Moodle: asignar o volver a crear) con `PUT /moodle/courses/:code` tras borrar. Verificada en Chrome |
| 26 | Detalle de tarea importada › «Mis cambios» | **Construida con datos de ejemplo** (`demo/myChanges.ts`); «Volver a mi versión» desactivado. Falta hito 5 en el backend (`/tasks/:id/changes`, `/revert`, `hasLocalChanges`) |
| 02 Tablero | Carrusel horizontal de columnas (300 px, panel `bg-column`) con flechas; «Añadir tarea» y «Mostrar N más» en el pie de cada columna; sin botón «Nueva tarea» en la cabecera | **Implementado** (verificado en Chrome, 1366 px) |
| Inicio y shell (01–03) | Navegación, inicio, tablero, lista y filtros | **Implementados**; Documentos y Asistente IA existen como demos fuera del MVP. El cajón móvil (52) existe, pero falta revisar visualmente a 390 px; algunas acciones del tablero indicadas en Figma siguen pendientes |

## 2. Capas

```
api/review.ts           getReviewItems(type?), resolveReviewItem(id, action) + tipos del contrato
api/tasks.ts            getTask(id)  ← las tareas con aviso «ya no está» no salen en GET /tasks
hooks/useReview.ts      carga avisos, recupera las tareas ocultas con getTask, resuelve y avisa al padre
hooks/useMoodleSync.ts  «Sincronizar ahora»: estado, mensaje accesible (describeSync), ignora doble clic
utils/reviewView.ts     reglas de presentación puras (agrupar, contar, textos de fecha, etiquetas de cambios)
components/moodle/      MoodlePage → MoodleSummary | ReviewPanel → ReviewCards (4 tarjetas)
```

Reglas que conviene saber:

- **Datos reales, no simulados.** `VITE_USE_MOCKS` está apagado por defecto; Revisión siempre llama a la API. Los datos de prueba de los tests están en `components/moodle/testData.ts`.
- **`returned` va dentro de «Ya no está»** y primero, porque el contrato y el backend lo cuentan en `reviewCounts.missing`.
- **`changes[].before/after` de `subjectId` son ids**: el frontend los traduce al nombre de la materia; un id desconocido se muestra como «Otra materia».
- **Descartar** y **Conservar solo una** piden confirmación (`ConfirmDialog`) porque borran una tarea.
- **Errores:** `404` y `409` al resolver significan «ya estaba resuelto/no existe»: el aviso se quita de la lista sin error.
- **Archivo v0.2:** ya **no se usa**. `ArchivedTasks`, `getArchivedTasks` y `confirmTask` se eliminaron; lo que quedó archivado lo migró el backend a «Ya no está en Moodle» (CP-006, migración 007).
- **Accesibilidad:** pestañas ARIA con flechas (tabindex itinerante), anuncios `role="status"` tras cada acción, foco gestionado en los diálogos.

## 3. Pruebas ejecutadas

| Tipo | Qué | Resultado |
|---|---|---|
| Caja blanca | `npm test` (53 archivos; verificación de `develop`, 2026-12-15) | **660 pruebas pasan** |
| Tipos / lint / build | `npx tsc -b`, `npx oxlint`, `npm run build` | Sin errores |
| Caja negra (API real) | [`auditoria/revision-blackbox.cjs`](auditoria/revision-blackbox.cjs) contra una copia del backend con las fixtures `1-inicial → 2-siguiente → 3-reaparece` | Todas las comprobaciones OK (ver § 4) |
| Navegador (Chrome) | Resumen, `missing`, `duplicate`, `changed` (aceptar y conservar reales) y `returned` tras una segunda sincronización, tema claro | Correcto; un fallo visual (etiquetas de columna del duplicado desalineadas) corregido |

**No verificado en esta revisión:** tema oscuro/acento azul en estas pantallas, vista móvil y errores 429/503 reales de «Sincronizar ahora». El proyecto tiene cuatro pruebas E2E de humo; los flujos de usuario de estas pantallas aún no están automatizados.

### Cómo repetir la caja negra

```bash
# Copia el backend a una carpeta temporal con node_modules y arranca en otro puerto (no toques el 3000 de Leo)
PORT=3999 MOODLE_ENCRYPTION_KEY=<64 hex> npm run dev      # dentro de la copia
node docs/tecnica/auditoria/revision-blackbox.cjs <carpeta-copia>
# Frontend contra ese backend:
API_PROXY=http://localhost:3999 npm run dev -- --port 5199  # variable nueva de vite.config.ts
```

## 4. Qué se comprobó contra la API real

Conexión (la respuesta no devuelve la URL), alta de 5 tareas en la primera sincronización, `archived`/`restored` siempre 0, avisos `missing`/`duplicate`/`changed` tras la segunda, idempotencia al repetir, `reviewCount`/`reviewCounts` iguales a `/review`, `lastSyncSummary`, forma `changes[{field,before,after}]`, tarea oculta ausente de `GET /tasks` pero accesible con `GET /tasks/:id`, filtro `?type=`, `400` por parámetro o tipo desconocido, `400` por acción incorrecta, `404`, `409` al resolver dos veces, `keep` devuelve la tarea a la lista, `returned` tras reaparecer y `relink`.

## 5. Para la sesión Backend y para Leo

1. **Figma 39 vs contrato:** Figma muestra «Volvió a Moodle» dentro de la pestaña «Cambió en Moodle»; el contrato y el backend lo cuentan en `missing`. Se implementó **según el contrato**. Leo decide si se corrige Figma o el contrato.
2. **Archivo v0.2:** resuelto (ver arriba): el frontend dejó de usar `GET /tasks/archived` y `POST /tasks/:id/confirm`, así que el backend puede retirarlos (aviso en la bitácora, Q-09).
3. **Observado en la caja negra:** con títulos idénticos `similarity` puede ser 100; el `lastSyncSummary` se sobrescribe con una resincronización idempotente (queda en «0 cambios»), lo que borra el resumen de la anterior; ambas cosas son comportamientos válidos pero conviene que el backend confirme que son intencionales (O-11 ya describe el `GET` con efectos).
4. **Backend implementado desde esta sesión:** tipo `subject`, `GET/PUT /moodle/courses` y su resolución. **Pendiente:** conectar la vista 25; `Task.hasLocalChanges` y `GET /tasks/:id/changes` aún no están implementados.
5. **No implementado a propósito:** sincronización automática al abrir la app (`syncOnOpen` solo se guarda).
