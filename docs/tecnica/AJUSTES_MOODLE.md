# Ajustes y conexión con Moodle (frontend, Módulo 2)

Pantallas de Figma 14, 15, 19, 20, 21 y 28 → `frontend/src/components/settings/`. Se entra desde el engranaje del menú lateral. Informe de pruebas de usabilidad: [`INFORME_USABILIDAD_MODULO2.md`](../diseno/INFORME_USABILIDAD_MODULO2.md).

## Qué hay

| Sección | Pantalla | Archivo | Dónde se guarda |
|---|---|---|---|
| General | 28 | `GeneralSettings.tsx` | API: `PUT /api/settings` (`autoPriority`, `defaultPriority`, `timeFormat`) |
| Tema | 15 | `ThemeSettings.tsx` | **Navegador** (`localStorage`), no la API (decisión D-05) |
| Sincronización | 14, 19, 21 | `SyncSettings.tsx`, `MoodleUrlField.tsx`, `MoodleHelpDrawer.tsx`, `InfoTooltip.tsx` | API: `syncOnOpen`, `missingTaskMode`, `autoDeleteDays`; y `/api/moodle/connection` |
| Notificaciones | 20 | `NotificationSettings.tsx` | API: `notificationChannel`, `reminderOffsets`, `reminderDelivery`, `overdueDailyAlert`, `syncAlerts` |

Las pantallas dicen «Se guarda automáticamente»: no hay botón Guardar. Cada control envía **solo el campo que cambió** (`PUT` parcial). `useSettings` actualiza la pantalla al instante («optimista») y, si el servidor rechaza el cambio, vuelve al valor anterior y muestra su mensaje.

Dos efectos ya visibles de los ajustes: el **formato de hora** (24/12 h) cambia cómo se muestra `dueTime` en tarjetas y detalle, y la **prioridad por defecto** precarga el formulario de nueva tarea. El resto (recordatorios, sincronizar al abrir, prioridad por cercanía) solo se guarda: su efecto lo da el backend.

## La URL de Moodle es de solo escritura

Lleva un token personal. Reglas que cumple el frontend (contrato § 2.5 y § 6.6):

1. Nunca se muestra: solo «Guardada para `<dominio>` · por seguridad no se vuelve a mostrar».
2. «Cambiar URL» abre el campo **vacío** (no precarga la anterior).
3. El campo está enmascarado (como una contraseña), con «Mostrar/Ocultar».
4. Vive solo en el estado del campo hasta guardar; después se borra. No va a `localStorage`, a la URL de la página ni a los anuncios para lectores de pantalla. Comprobado en el navegador: el token no aparece en el DOM, el almacenamiento ni la red tras guardar.
5. Si el backend la rechaza (400), la anterior se conserva y se muestra su mensaje.
6. «Desconectar» pide confirmación; las tareas ya importadas se quedan.

## Datos simulados → backend real

Ajustes y conexión con Moodle son `NUEVO` en el contrato; el backend aún no los implementa. `frontend/src/api/settings.ts` y `moodleConnection.ts` eligen entre:

- `api/mocks/*.mock.ts` — **simulación** con la forma exacta de las respuestas y los errores del contrato (400 con `{ error }`). Es la opción por defecto.
- `request('/settings')`, `request('/moodle/connection')`… — la llamada real.

Se cambia con `VITE_USE_MOCKS=false` (al arrancar Vite o al construir la imagen de Docker). Ningún componente cambia. El estado del mock vive en memoria: se pierde al recargar la página.

Reglas de validación (`utils/settingsRules.ts`, p. ej. «borrar tras N días, N ≥ 3» y «la ventana empieza antes de terminar») son las del contrato § 3.4 y las usan a la vez el mock y los formularios (para avisar junto al campo sin esperar al servidor).

## Pendiente de otros hitos o del backend

| Qué | Depende de |
|---|---|
| Endpoints `GET/PUT /api/settings`, `PUT/DELETE /api/moodle/connection`, `POST /api/moodle/connection/test` y `GET /api/moodle/status` con la forma nueva | Backend, hito 3 |
| Sincronizar al abrir la app (`POST /api/moodle/sync` si `syncOnOpen` y `configured`) | Backend + conexión real |
| Generar los avisos y recordatorios | Backend, hito 6 |
| «Perfil» y «Materias» del submenú de Figma; zona horaria y primer día de la semana | Cuentas (hito 7) y módulo de materias |

## Decisiones del módulo

- **Pantalla «29»:** el alcance decía 29 (Iniciar sesión) pero también «General»; se implementó la **28** (Configuración — General). Si se quería la 29, es del hito de cuentas.
- **Tema fuera de la API:** `ThemeSettings` y el botón de luna del menú usan el mismo hook (`useTheme`).
- **Vista previa de los 4 temas:** cada caja lleva `data-theme` + `data-accent`; `tokens.css` recalcula el acento en cada elemento con `data-theme`, así la caja enseña su propio color aunque el tema activo sea otro. Regla: una vista previa lleva **siempre los dos atributos**.
- **Foco:** `Modal` gestiona el foco para todos los diálogos (entra, se queda dentro con Tab, vuelve al cerrar).
