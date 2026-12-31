# Sistema de diseño — StudyFlow

> El diseño vive en el archivo de Figma «StudyFlow». Este documento es su resumen en el repositorio: tokens, tipografía, componentes, pantallas y reglas que el frontend debe respetar. Si Figma y este documento no coinciden, manda Figma y se corrige aquí (con una entrada en la [bitácora](../colaboracion/BITACORA.md)).
>
> Lo implementa Claude en `frontend/`. Antigravity lo consulta para saber qué datos necesita cada pantalla (la relación pantalla → endpoint está en [`API_CONTRACT.md`](../api/API_CONTRACT.md) § 4).

## 1. Páginas del archivo de Figma

| Página | Contenido |
|---|---|
| Portada | Nombre y versión |
| Fundamentos | Tokens (color, espaciado, radios, bordes), tipografía, sombras y guías de uso |
| Componentes | 43 conjuntos de componentes con variantes y 70 componentes sueltos (59 iconos) |
| Pantallas | 53 pantallas numeradas (§ 5) |
| Evaluación | Contraste WCAG AA, usabilidad, principios de Dieter Rams y simulación de implementación |
| Móvil · Guía, Fundamentos, Componentes, Pantallas (Noche) y Propuestas | Sistema de diseño para celular (§ 7) |

## 2. Tokens

Los nombres de los tokens se conservan en el código (por ejemplo, como variables CSS `--color-bg-app` o clases de Tailwind) para que diseño y código hablen igual.

### Color (colección «Color», modos Light y Dark)

Valores del modo claro. El modo oscuro tiene los mismos nombres con otros valores (ver Figma, pantallas 08, 42, 43 y 44).

| Grupo | Tokens (claro) |
|---|---|
| Fondos | `bg/app` #F4ECEB · `bg/sidebar` #FAF2F1 · `bg/surface` #FFFFFF · `bg/surface-hover` #FAF2F1 · `bg/column` #EFE6E5 · `bg/input` #FAF2F1 · `bg/overdue` #FFF0EE |
| Bordes | `border/subtle` #E9E1E0 · `border/strong` #CCC5C4 · `border/field` #7B7675 |
| Texto | `text/primary` #1E1B1A · `text/secondary` #4A4645 · `text/muted` #625D5D · `text/on-accent` #FFFFFF |
| Acento | `accent/default` → `brand/base` · `accent/hover` → `brand/stronger` · `accent/strong` → `brand/strong` · `accent/soft` → `brand/soft-light` · `accent/text` → `brand/text-light` |
| Estado | `status/info` #2563EB · `status/warning` #D97706 · `status/success` #16A34A · `status/danger` #DC2626, con variantes `-soft` (fondo con opacidad), `-text` (texto AA) y `-strong` |
| Prioridad | `priority/high` #DE4C4A · `priority/high-text` #B91C1C · `priority/high-soft` |
| Materias | `subject/blue` · `cyan` · `indigo` · `emerald` · `purple` · `rose` · `amber` · `sky` (el color es la clave de la materia) |
| Otros | `overlay/backdrop` #000000 (con opacidad) |

### Tema de acento (colección «Tema de acento», modos Rojo y Azul StudyFlow)

| Token | Rojo (por defecto) |
|---|---|
| `brand/base` | #DE4C4A |
| `brand/strong` | #C53D3B (botón principal; cumple AA con texto blanco) |
| `brand/stronger` | #A32426 |
| `brand/text-light` / `brand/text-dark` | #A32426 / #FFB3AD |
| `brand/soft-light` / `brand/soft-dark` | #FFDAD7 / #5D3F3D |

Las colecciones «M3 · Color» y «M3 · Forma» son la equivalencia con Material 3, usada como referencia de consolidación. El frontend usa los tokens de «Color» y «Dimensión».

### Dimensión (colección «Dimensión»)

| Tipo | Valores (px) |
|---|---|
| Espaciado `space/*` | 2, 3, 4, 6, 8, 10, 12, 14, 16, 20, 24, 32, 48 |
| Radios `radius/*` | `xs` 4 · `sm` 8 · `md` 12 · `lg` 16 · `xl` 28 · `full` 999 |
| Bordes `stroke/*` | `default` 1 · `focus` 1.5 · `strong` 2 |

### Tipografía (Inter)

| Estilo | Peso | Tamaño / interlineado |
|---|---|---|
| Display/Page title | Bold | 24 / 32 |
| Display/Stat value | Bold | 24 / 30 |
| Title/Task | Semi Bold | 20 / 28 |
| Title/Modal | Semi Bold | 17 / 24 |
| Title/Card | Medium | 15 / 22 |
| Label/Strong · Label/Default | Semi Bold · Medium | 14 / 20 |
| Body/Default | Regular | 14 / 20 |
| Body/Small · Label/Small | Regular · Medium | 13 / 18 |
| Label/Button | Semi Bold | 13 / 18 |
| Caption/Count · Caption/Annotation | Semi Bold · Medium | 12 / 16 |
| Caption/Badge · Caption/Overline | Medium · Semi Bold | 11 / 16 |

Los estilos `M3/*` (Roboto) son solo de referencia.

### Sombras y foco

`Shadow/sm`, `Shadow/md` y `Focus/ring` (anillo visible en todo elemento enfocable con teclado).

### Implementación en el código (Módulo 1)

| Qué | Dónde |
|---|---|
| Valores de todos los tokens (claro, oscuro, rojo, azul) | `frontend/src/styles/tokens.css` |
| Enlace con Tailwind: clases `bg-bg-app`, `text-text-primary`, `border-border-subtle`, `bg-accent-strong`, `text-page-title`, `rounded-md`… | `@theme inline` en el mismo archivo. Se borró la paleta por defecto de Tailwind: una clase de color que no sea un token no existe |
| Tema y acento | Atributos `data-theme` y `data-accent` de `<html>`; preferencia en `localStorage` (`studyflow.theme`: sistema por defecto, `studyflow.accent`); lógica en `frontend/src/theme/` |
| Espaciado | La escala de Tailwind (1 unidad = 4 px) ya contiene los 13 valores de `space/*`; usar solo esos |
| Contraste AA | `frontend/src/styles/contrast.test.ts` comprueba los pares texto/fondo en las 4 combinaciones |

**Fuente de los valores (2026-12-12):** se leyeron del archivo de Figma «StudyFlow — Design System y pantallas» (clave `2jt2LkC1jfyiGuMINOtegh`): colecciones Color (claro y oscuro), Tema de acento, Dimensión y estilos de texto. Reglas que Figma fija y el código sigue: la pastilla de **materia es neutra** (punto de color + nombre en texto secundario; sin materia = punto discontinuo), la prioridad Alta/Media/Baja usa rojo/ámbar/azul, los fondos «suaves» llevan transparencia (p. ej. `#2563eb1f`), la vencida lleva pastilla sólida «VENCIDA» + «hace N días», el foco es un anillo de 3 px de acento, `Overline` lleva +6 % de espaciado y `Page title` −2 %.

**Valores derivados (Figma no los define):** el tono suave del acento azul y los rellenos `status-info-strong`, `status-warning-strong` y `status-success-strong` (este último, `#15803d`, porque el `#16a34a` de Figma no llega a AA con texto blanco).

**Discrepancia abierta, a decidir por Leo:** la tabla «Tema de acento» de Figma (nodo `27:197`) dice `brand/stronger #a83432`, `text-light #b03330` y `text-dark #f27c7a` para el rojo, pero las variables que usan las pantallas valen `#a32426`, `#a32426` y `#ffb3ad`. El código usa las **variables de las pantallas**.

## 3. Componentes

Cada componente de Figma debería tener un componente de React con el mismo nombre en inglés.

| Grupo | Componentes (variantes) |
|---|---|
| Acciones | Button (30), Icon button (4), Menu item (3) |
| Navegación | Sidebar (6), Sidebar móvil (cajón), Nav item (3), View tab (2), Review tab (2) |
| Formularios | Text field (4), Select (2), Secret field (4), Search field, Toggle (4), Task checkbox (6), Appearance switch (3), Channel option (2), Color swatch (16), Theme card (4), Subject form (3), Setting row (4) |
| Selectores | Date picker, Time picker, Subject picker |
| Datos | Badge (9), Status pill (3), Subject dot (8), Subject chip (9), Overdue indicator (2), Progress bar (11), Stat card (4), Sync metric (4), Avatar (2) |
| Tareas | Task card (5), Kanban column header (5), Detail field (6), Calendar day (10), Calendar event (3), Calendar cell (4) |
| Moodle y Revisión | Integration card (3), Review item (6), Review summary row |
| Documentos e IA | Document row (3), Chat message (3), Citation chip |
| Mensajes | Confirm dialog (3), Notification (4), Notification item (2), Alert banner (10), Tooltip, Empty state, Skeleton (2) |
| Ayuda | FAQ item (2), Help step, Section title |
| Iconos | 59 iconos `Icon/*` de 24 px, trazo de `currentColor` (por ejemplo `Icon/trash`, `Icon/refresh`, `Icon/bell`) |

## 4. Reglas de uso

- **Contraste WCAG AA:** 4.5:1 para texto normal y 3:1 para texto grande e iconos. Los textos de estado usan las variantes `-text`, no el color base.
- **Objetivos táctiles** de al menos 44 × 44 px en móvil.
- **Teclado:** todo lo que se puede hacer con el ratón se puede hacer con el teclado; `Esc` cierra modales; el foco se ve (`Focus/ring`).
- **Acciones destructivas** (borrar tarea, materia o datos) siempre con Confirm dialog; borrar todos los datos pide la contraseña (pantalla 18).
- **Estados obligatorios** en cada vista que pide datos: cargando (Skeleton, pantalla 50), vacío (Empty state, 48 y 40), sin resultados (49), error y sin conexión (51).
- **Sin conexión (51), coherencia:** si el aviso dice que no se puede guardar, nada en la pantalla debe sugerir lo contrario: Status pill en `Status=Error` («Sin conexión con el servidor»), tarjetas sin acciones (`Show actions` desactivado) y nunca en *Hover*, casillas atenuadas y «Añadir tarea» / «Nueva tarea» desactivados. Implementado en el código (2026-12-14).
- **«Próximamente»:** las funciones fuera del MVP (Google Calendar, recuperar contraseña) se muestran deshabilitadas con esa etiqueta.
- **Moodle es la fuente de verdad** en título, descripción, fecha y materia de una tarea importada; la interfaz lo indica con «Lo actualiza Moodle» (pantallas 10 y 26).

## 5. Pantallas

| Área | Pantallas |
|---|---|
| Tareas | 01 Inicio · 02 Tablero · 03 Lista · 13 Calendario · 34 Lista con tareas sin materia y sin fecha · 48 Sin tareas · 49 Búsqueda sin resultados · 50 Cargando · 51 Sin conexión |
| Crear y editar tarea | 04 Nueva tarea · 33 Nueva tarea (solo título obligatorio) · 54 Título demasiado largo (más de 250, CP-005) · 10 Edición · 11 Elegir día y hora · 12 Elegir o crear materia · 35 Recordatorio · 26 Tarea importada, «Mis cambios» |
| Materias | 16 Configuración › Materias · 27 Borrar materia con tareas |
| Moodle | 07 Resumen · 36 Sin configurar · 37 Error de sincronización · 14 Configuración › Sincronización · 19 Tooltip · 21 Ayuda para conectar |
| Revisión | 22 Ya no está · 38 Ya no está (borrado automático) · 23 Posible duplicado · 24 Cambió en Moodle · 25 Materias · 39 Volvió a Moodle · 40 Todo revisado |
| Cuenta | 29 Iniciar sesión · 30 Crear cuenta · 31 Sesión expirada · 17 Perfil · 32 Seguridad y sesión · 18 Confirmar borrado |
| Configuración | 28 General · 15 Tema · 20 Notificaciones · 41 Centro de notificaciones |
| Fuera del MVP | 05 Documentos · 06 Asistente IA |
| Modo oscuro | 08 · 42 · 43 · 44 |
| Móvil | 09 · 45 · 46 · 47 · 52 · 53 |

## 6. Diferencias entre diseño y reglas

Si aparece una diferencia, se anota aquí y se corrige en Figma; mientras tanto, manda la regla de negocio. Hoy no hay ninguna abierta.

### Estado de implementación en el frontend (sesión Frontend, 2026-12-14)

Distingue **construida con datos reales**, **construida con datos de ejemplo** (carpeta `frontend/src/demo/`, con un aviso «Datos de ejemplo» visible) y **pendiente**. Detalle técnico: [`REVISION_MOODLE.md`](../tecnica/REVISION_MOODLE.md).

| Pantalla | Estado |
|---|---|
| 01 Inicio | Construida con **datos reales** (tareas y materias); la tarjeta «Pregunta a tus apuntes» es de ejemplo |
| 02 Tablero | Carrusel horizontal (columnas de 300 px, flechas), pie «Añadir tarea» y «Mostrar N más» (3 visibles); sin botón «Nueva tarea» en la cabecera |
| 03 Lista | Pestañas con icono; recuento solo en la activa; buscador con atajo «/» |
| 05 Documentos · 06 Asistente IA | Construidas con **datos de ejemplo** (fuera del MVP) |
| 07, 22–24, 36–40 Moodle y Revisión | Construidas con **datos reales** |
| 25 Revisión › Materias | **Datos reales** (backend hito 4): nueva (poner nombre y color), parecida (fusionar o mantener separadas) |
| 27 Borrar materia | Con la segunda pregunta de Moodle (`PUT /moodle/courses/:code`) |
| 55–58 Temas especiales | **Pink Floyd** y **Whole Lotta Red** en Configuración › Tema (pantalla 15 › «Tema especial») y en toda la app. Tokens de las variables de Figma en `tokens.css` (`html[data-special]`), fondo ilustrado (`ThemeBackdrop`), vidrio con `backdrop-filter`, tipografía Pirata One / Grenze Gotisch / Space Mono (solo Whole Lotta Red). Son oscuros; apariencia y acento quedan en pausa. Contraste AA probado en `contrast.test.ts` |
| 26 Detalle › «Mis cambios» | Construida con **datos reales** (desde 2026-12-17, `GET /tasks/:id/changes` y `POST /tasks/:id/revert`), igual que el resto del detalle (dos columnas, «Lo actualiza Moodle», «Abrir en Moodle») |
| 41 Centro de notificaciones | Construida con **datos de ejemplo** (campana del menú) |
| 48 Sin tareas · 49 Búsqueda sin resultados | Implementadas (QA de persistencia, 2026-12-15): «Aún no tienes tareas» y «Sin resultados para «…»» con «Limpiar búsqueda y filtros» |
| 50 Cargando | Esqueletos con brillo para lista, tablero, calendario, inicio y tarjetas; estado de error con «Reintentar» |
| 52 Menú móvil | Cajón existente con la navegación de Figma (Inicio, Documentos, Asistente IA); no se revisó visualmente en 390 px |
| 10, 11, 12, 35 Edición en línea | Una sola ventana para ver y editar (`TaskEditorModal`): título y descripción en su sitio y selectores de **materia** (buscar y «Crear materia»), **fecha y hora** (atajos, mes, hora escrita o sugerida; 23:59 = sin hora), **prioridad**, **estado** y **recordatorio**. Todos son datos reales: el recordatorio por tarea se guarda en el servidor (`reminders`/`reminderAt`, CP-010). La descripción mide 4 líneas fijas y tiene un contador al acercarse al tope de 3 000 caracteres (Q-05). Sustituye al formulario de edición y a la ventana de detalle. El «…» de la cabecera de Figma no se construyó |
| 02 Tablero, arrastrar | El carrusel se desplaza solo al acercar una tarjeta arrastrada a los bordes (el «imán» se apaga mientras se arrastra) para soltarla en una columna lejana |
| 59 Descripción ampliada | `DescriptionField` (campo de **4 líneas fijas**, sin asa de redimensión, con scroll interno) y `DescriptionDialog` (640 px; «Listo» o Ctrl + Enter confirman, «Cancelar» o Esc descartan). Usado en Nueva tarea y en el editor |
| 60 Recordatorio personalizado | «Personalizado…» abre el selector de fecha **sin atajos** con la cabecera «Avisarme el vie 11 dic · 20:00»; un aviso **anterior a la creación** de la tarea o **posterior a la fecha límite** se rechaza junto al campo con su motivo y desactiva «Guardar cambios». **Se guarda en el servidor** (`reminderAt`, siempre con zona) |
| 65 y 66 Cabecera fija | Transparente arriba, con `--bg-header` y desenfoque al desplazar (`useScrolled`, `IntersectionObserver`). Verificado en Pink Floyd |
| 67 Combobox de materia | `Combobox` (ARIA *combobox*): filtra sin tildes, ↓/↑/Enter/Esc, «Crear materia «…»». En Nueva tarea y en «Fusionar con…» (27) |
| 68–70 Tablero vacío y filtrado | «Añadir tarea» **arriba** de Hoy, Próximas y Sin fecha, sin «+» en la cabecera; textos de columna vacía de Figma |
| 71 y 73 Combo | `Combo` (ARIA *listbox*): General › Prioridad por defecto y Notificaciones › Cuánto antes avisarme, con descripción por opción. El resto de selectores cortos sigue con `<select>` nativo |
| 01 / 53 Aviso de materias | Banner en Inicio con `reviewCounts.subject` (**dato real**), lleva a Moodle › Revisión › Materias |
| 02 Tablero al borde | El tablero llega al borde de la ventana con 32 px tras «Completadas» (separador final) |
| 26 «Mis cambios» | Sobre `api/taskChanges.ts` con la **API real** (`PENDING.taskChanges = false`): cargando, vacío, error con «Reintentar», confirmación y éxito; una entrada por versión. Tras «Volver a mi versión» el formulario toma los valores restaurados. Los ejemplos (`api/mocks/`) quedan solo para pruebas |
| 01 «Completado · histórico» | Con `GET /api/stats` real (`completedTotal` no baja al borrarse las completadas); cargando («Cargando…») y error con «Reintentar» dentro de la tarjeta |
| 02 Nota de «Completadas» | Visible: «Las tareas completadas se borran solas 24 horas después de completarse» (el backend ya las borra, CP-011) |
| 41 Notificaciones | Sobre `api/notifications.ts`; el aviso «por revisar» usa el contador real. **Lista de ejemplo** hasta el hito 6 |
| **Pendiente** | 46 hoja inferior móvil; 17, 18, 29–32 (cuenta y sesión) y 61–64 (recuperar contraseña: CP-012); 53 (Inicio móvil, sin revisar); migrar el resto de `<select>` a `Combo`; revisar los temas especiales en móvil |

### Cambios del design system v0.5 aplicados al código (16 dic)

- **Variable nueva `bg/header` → `--bg-header`** (claro y oscuro = `bg/app`; Pink Floyd `#06070CC7`; Whole Lotta Red `#050404CC`).
- **Iconos nuevos:** `maximize` (Ampliar). `key` se añadirá con las pantallas de contraseña.
- **Reglas de layout** (Fundamentos): 1 y 2 (ancho estable) → un solo contenedor con scroll por página, `<main>` con `scrollbar-gutter: stable`; 3 (cabecera fija) → `.sf-page-header`; 4 (campos de texto largos) → descripción de alto fijo.
- **Componentes sacados de las pantallas:** el código ya los reutilizaba (`ViewSwitcher`, `Sidebar`, tarjetas de Inicio y de Moodle); los nuevos son `DescriptionField`, `DescriptionDialog`, `Combo`, `Combobox` y `Popover` (compartido por los selectores).
- **No se aplicó:** `ListFilter`, `SettingsNav`, `ReviewTabs`, `BrandMark` y `ModalFooter` como componentes separados. Hoy esas piezas viven dentro de `App.tsx`, `SettingsPage`, `ReviewPanel` y `Sidebar`; extraerlas es una refactorización sin cambio visual que no se hizo para no mezclarla con esta entrega.

Los tokens de animación (`.skeleton`, `.sf-fade-in`, `.sf-shake`) están en `frontend/src/index.css` y se apagan con «reducir movimiento».

Corregidas el 2026-12-12:

| Pantalla | Diferencia | Corrección en Figma |
|---|---|---|
| 04 | No tenía campo de hora; la 33 sí | Fila «Fecha límite» + «Hora (opcional)», con «Fin del día» y la ayuda «Sin hora, vence a las 23:59» |
| 14 | Mostraba la URL de Moodle enmascarada, pero la API nunca la devuelve | El campo (Secret field, variante Connected) muestra «Guardada para aulavirtual.ug.edu.ec · por seguridad no se vuelve a mostrar», con un candado y sin el botón de ver. Se añadieron «Cambiar URL» (`PUT /moodle/connection`) y «Desconectar» (`DELETE /moodle/connection`). El cambio del componente también llega a las pantallas 19 y 21 |
| 16 | El texto decía que cada tarea tiene una materia | «Una tarea puede tener una o quedar «Sin materia»» |

Corregidas el 2026-12-14 (auditoría, segunda ronda):

| Pantalla | Diferencia | Corrección en Figma |
|---|---|---|
| 51 | El aviso decía que no se guardaría nada, pero el pie decía «API conectada · PostgreSQL», las tarjetas mostraban Editar y Borrar (una en *Hover*) y «Añadir tarea» seguía activo | Status pill `Status=Error` «Sin conexión con el servidor», tarjetas sin acciones y en estado normal, casillas atenuadas, «Añadir tarea» desactivado y texto: «Hasta que vuelva la conexión no se pueden crear ni editar» |
| 54 (nueva) | Faltaba el estado de error del título largo (CP-005, máximo 250) | Copia de la 33 con el campo Título en `State=Error` y la ayuda «El título no puede tener más de 250 caracteres. · 267/250» |

## 7. Móvil (tema Noche)

> Solo diseño: la app para celular todavía no está implementada. En Figma, la página «Móvil · Guía» resume esta sección.

Tema elegido el 2026-12-30: **Noche**. Lienzo de 390 × 844. Los colores viven en la colección «Móvil · Tema», con los modos Noche, Material You y Cristal; solo Noche tiene pantallas.

### 7.0 Antes de programar

- **Falta aprobar la app nativa.** `REQUISITOS.md` dice «Web responsive», y `CLAUDE.md` y `AGENT_RULES.md` no asignan `mobile/` a nadie. Hace falta una propuesta aprobada en `CHANGE_PROPOSALS.md` (el PR 35 ya usa CP-013 y CP-014) con responsable, rama y alcance.
- **Navegación:** barra inferior con Inicio, Tareas, Calendario, Moodle y «+». Inicio es la opción Noche de la página «Móvil · Propuestas». Mi perfil se abre desde el avatar de Inicio (propuesta).
- Para celular, esta sección sustituye a las pantallas móviles de § 5 (09, 45–47, 52 y 53). En Figma, ignorar la página «Móvil · Archivo».
- **Conexión:** la URL base de la API debe ser configurable. El backend sirve HTTP y no tiene inicio de sesión: HTTPS lo pone un proxy (por ejemplo, `tailscale serve`) y solo en red privada.
- **Errores:** mostrar el campo `error` de la respuesta. El límite de 10 por minuto (`429`) es compartido por guardar, probar y sincronizar Moodle. Sin conexión, desactivar las acciones que escriben.
- **Zona horaria:** al abrir, `GET /settings`; si difiere de la del celular, `PUT /settings` con `timezone`.

### 7.1 Tokens (modo Noche)

Todos los nombres llevan el prefijo `movil/`.

| Token | Valor | Uso |
|---|---|---|
| `bg/app` | `#000000` | Fondo |
| `bg/surface` | `#141519` | Tarjetas y filas |
| `bg/chip` | `#1D1F25` | Chips, campos y botón secundario |
| `bg/nav` | `#1A1C21` | Barra inferior, hojas y diálogos |
| `bg/track` | `#2C2F37` | Asa y pistas |
| `bg/hero`, `accent/default`, `bg/nav-active` | `#8CC2FF` | Destacado y acción principal |
| `text/on-accent`, `text/on-hero`, `text/on-nav-active` | `#04203F` | Texto sobre el acento |
| `text/primary` | `#F6F7F9` | Texto |
| `text/muted` | `#A3A8B3` | Texto secundario |
| `status/danger-text` | `#FF9D9D` | Vencida y borrar |
| `border/check` | `#8C919C` | Borde de la casilla |
| `priority/high`, `priority/medium`, `priority/low` | `#FF9D9D`, `#FFC46B`, `#8CC2FF` | Bandera de prioridad |
| `subject/{color}` | blue `#60A5FA`, cyan `#22D3EE`, indigo `#818CF8`, emerald `#34D399`, purple `#C084FC`, rose `#FB7185`, amber `#FBBF24`, sky `#38BDF8` | Color de materia según `Subject.color` (siempre junto al nombre) |
| `radius/hero`, `radius/card`, `radius/control` | 28, 20, píldora | Formas |

Texto (Inter), estilos `Móvil/`: Título 28/34, Destacado 24/28, Cifra 22/28, Sección 17/24, Tarea 15/20, Botón 15/20, Detalle 13/18, Navegación 12/16. Toda acción táctil mide al menos 44 px.

### 7.2 Componentes (prefijo `Móvil/`)

| Nivel | Componentes |
|---|---|
| Átomos | Casilla (Pendiente, Hecha), Botón de icono, Nueva tarea, Botón, Botón ancho (Principal, Secundario, Peligro), Chip (activo o no), Chip de acción, Día (Normal, Elegido), Puntos de pestaña, Interruptor, Avatar, Progreso, Arte · Redes |
| Moléculas | Fila de tarea (Normal, Vencida, Hecha), Fila de opción, Campo, Aviso, Métrica, Destino, Cambio, Estado vacío |
| Organismos | Lo siguiente, Barra inferior, Tarjeta de revisión, Vista previa de tema, Tarjeta de estudio, Teclado (solo referencia, no se programa) |

Las hojas inferiores y el diálogo de borrado todavía son marcos dentro de las pantallas, no componentes.

### 7.3 Pantallas y API

Las pantallas están numeradas en orden y agrupadas en secciones de «Móvil · Pantallas (Noche)»:

| Grupo | Pantallas |
|---|---|
| 1 Tareas: ver y completar | 01 Tareas, 02 Filtrar y ordenar, 03 Completar, 04 Completadas |
| 2 Tareas: crear | 05 Nueva rápida, 06 Fecha, 07 Prioridad, 08 Materia, 09 Recordatorio |
| 3 Tareas: detalle, editar y borrar | 10 Detalle, 11 Editar nombre y descripción, 12 Opciones, 13 Borrar, 14 Detalle de Moodle, 15 Mis cambios |
| 4 Calendario y tablero | 16 Calendario, 17 Tablero, 18 Deslizando, 19 Mover |
| 5 Moodle: conexión | 20 Sin conectar, 21 Conectar, 22 Conectado, 23 Resumen, 24 Error, 25 Ajustes, 26 Desconectar |
| 6 Moodle: revisión | 27 Ya no está, 28 Duplicado, 29 Cambió, 30 Comparar completo, 31 Materias, 32 Todo revisado |
| 7 Perfil y configuración | 33 Mi perfil, 34 Administrar materias, 35 Configuración, 36 Tema, 37 Tareas y formato, 38 Notificaciones |
| 8 Estudiar: material y tarjetas | 39 Material, 40 Tarjetas de un PDF, 41 Generar, 42 Generar más, 43 Borradores, 44 Sin IA |
| 9 Estudiar: repaso | 45 Elegir repaso, 46 PDF de una materia, 47 PDF en general, 48 Faltan tarjetas, 49 Pregunta, 50 Respuesta, 51 Terminado |

| Pantallas | Endpoints | Se calcula en el celular |
|---|---|---|
| 01–04 | `GET /tasks`, `PATCH /tasks/:id/toggle` | Búsqueda, orden, Hoy, Próximas, Vencidas y «Deshacer» |
| 05–09 | `POST /tasks`, `GET` y `POST /subjects` | Atajos de fecha; selector de hora del sistema |
| 10–15 | `GET`, `PUT`, `DELETE /tasks` (duplicar es un `POST`); `GET /tasks/:id/changes`, `POST /tasks/:id/revert` | Guardar cada dato al cambiarlo |
| 16 | `GET /tasks`, `GET /settings` | Agrupar por día |
| 17–19 | `PUT /tasks/:id`, `PATCH /tasks/:id/toggle` | Columnas, como en `frontend/src/utils/board.ts` |

El detalle de una tarea de Moodle (14) y «Mis cambios» (15) se revisaron contra el contrato, no con datos importados.

### 7.4 Reglas del tablero

- Columnas: Vencidas, Hoy, Próximas, Sin fecha y Completadas. Se ve una a la vez y la siguiente asoma.
- Las columnas no tienen fondo: solo las tarjetas, que ocupan el ancho de la columna (326 px).
- Los puntos sobre la barra inferior indican la pestaña visible; al deslizar, uno se apaga mientras el siguiente se enciende.
- «Añadir tarea» crea la tarea con la fecha de la columna (no aparece en Vencidas ni en Completadas). Próximas usa mañana.
- Al mover (como `board.ts`): Sin fecha borra fecha y hora; Hoy quita una hora ya pasada; Próximas conserva una fecha futura; salir de Completadas requiere además `toggle`.
- Para mover no se arrastra: se mantiene pulsada la tarea y se elige «Mover a». No se puede mover a Vencidas.

### 7.5 Crear y editar

- «+» y «Añadir tarea» abren la creación rápida sobre el teclado. Solo el nombre es obligatorio; «Añadir tarea» en una columna pone su fecha.
- Cada chip abre una hoja inferior (fecha, prioridad, materia, recordatorio). El chip con dato queda resaltado.
- Fecha: Hoy, Mañana, Fin de semana (sábado), Próxima semana (lunes), Sin fecha o un día del calendario. La hora exige fecha.
- Una sola materia por tarea y tres prioridades. La prioridad inicial es `Settings.defaultPriority` y se envía en el `POST`.
- Recordatorio: «Según mis ajustes» es `reminders: null`, «Sin recordatorio» es `[]`, y 10 min, 1 h y 1 día son `[10]`, `[60]` y `[1440]`. Al elegir uno se envía `reminderAt: null` (si existe, manda sobre `reminders`). Adelantar la fecha a antes de `reminderAt` da `400`.
- Título de hasta 250 caracteres y descripción de hasta 3 000.
- Las completadas se borran a las 24 h. Completar una de Moodle borra «Mis cambios» y «Deshacer» no lo recupera. Borrar una de Moodle impide reimportarla. Duplicar crea una manual: omitir un `reminderAt` pasado y recortar la descripción a 3 000.
- El detalle es una hoja inferior: cada fila o chip edita su dato y se guarda al momento. Nombre y descripción se editan sobre el teclado. Borrar pide confirmación.

La API no tiene repetición, subtareas, comentarios, adjuntos ni fechas escritas en lenguaje natural, así que no se diseñaron.

### 7.6 Moodle

| Pantallas | Endpoints |
|---|---|
| 20 Sin conectar, 21 Conectar, 22 Conectado | `GET /moodle/status`, `PUT /moodle/connection`, `POST /moodle/connection/test` |
| 23 Resumen, 24 Error | `GET /moodle/status`, `POST /moodle/sync` (`409` si hay una en curso, `429` más de 10 por minuto) |
| 25 Ajustes, 26 Desconectar | `GET`/`PUT /settings`, `DELETE /moodle/connection` |
| 27–32 Revisión | `GET /review`, `POST /review/:id/resolve` |

- La URL del calendario es de solo escritura: después de guardarla solo se muestra el dominio.
- La URL también se puede pegar desde el celular (decisión de Leo, 2026-12-30). Como lleva la clave personal y la API aún no tiene inicio de sesión, la app deberá usar HTTPS (por ejemplo, con Tailscale).
- Acciones de Revisión (`action`): `missing`: Descartar `discard`, Conservar `keep`. `returned`: Dejar aparte `keepSeparate`, Vincular `relink`. `duplicate`: La mía o La de Moodle `keepOne` + `keepTaskId`, Mantener ambas `keepBoth`. `changed`: La mía `keepMine`, La de Moodle `acceptMoodle`. `subject`: Guardar nombre `rename` + `name`, Separadas `keepSeparate`, Fusionar `merge` + `intoSubjectId`.
- El color de una materia nueva se cambia en la web.
- Si un cambio de Moodle es largo, la 29 lo recorta y «Ver completo» abre la 30: cada campo con «Tu versión» y «Moodle» enteros, desplazable, y los dos botones fijos abajo (`keepMine`, `acceptMoodle`). La elección vale para todos los campos; no se mezcla campo por campo.

### 7.7 Perfil y configuración

| Pantallas | Endpoints |
|---|---|
| 33 Mi perfil | `GET /subjects`, `GET /tasks?completed=false` (pendientes contados en el celular). La campana queda pendiente: `/notifications` aún no existe |
| 34 Administrar materias | `POST`, `PUT`, `DELETE /subjects` (al borrar con tareas: fusionar o dejar sin materia). Falta dibujar la hoja de editar y borrar |
| 35 Configuración, 36 Tema | El tema (Noche, Material You o Cristal) se guarda en el celular. Universidad: `PUT /settings`. Resto de la cuenta: pendiente, sin API. El calendario de Moodle abre la 21 o la 22 |
| 37 Tareas y formato, 38 Notificaciones | `GET`/`PUT /settings`. La 38 no dibuja el modo de franja horaria de `reminderDelivery` |

### 7.8 Tarjetas de estudio (propuesta, no implementado)

Depende de CP-013 y CP-014 (PR 35, sin aprobar) y de elegir un proveedor de IA. 39–44: material, tarjetas de un PDF, generar, generar más, borradores y error sin IA. Repaso elegido por Leo (2026-12-30): **A «Baraja»** (49, 50), una carta que se voltea; usa `POST /flashcards/:id/review` y termina en la 51. La opción en lista se descartó.

El material se muestra agrupado por materia (39). «Empezar repaso» abre la 45 para elegir **repaso general** (`GET /flashcards?due=true`) o **una materia** (`&subjectId=…`); los filtros son los propuestos en CP-014. Las tarjetas se generan por documento y heredan su materia.

Después se eligen los PDF: en la 46, los de una materia; en la 47, los de todo el material; uno a uno o todos. El celular filtra las tarjetas de hoy por `documentId`, así que no hace falta otro endpoint. Si un PDF elegido no tiene tarjetas, la 48 ofrece generarlas (`POST /documents/:id/flashcards`, una petición por PDF, sujeta a `429`), se revisan en la 43 y después se estudian; también se puede estudiar solo las que ya existen.

#### Reglas para implementar el repaso (decisión de Leo, 2026-12-30)

- **Las tarjetas se guardan** en la base de datos; no se generan en cada repaso. El progreso (`dueOn`) depende de eso, y solo se estudia lo que se aprobó.
- **Variedad:** el celular baraja las tarjetas en cada sesión y puede mezclar varios PDF.
- **«Generar más»** (40 y 42): `POST /documents/:id/flashcards` añade borradores y no borra ni reinicia las tarjetas que ya existen. CP-014 aún no lo dice: hay que añadirlo, junto con **evitar preguntas repetidas** (el servidor debe descartar las que ya existen para ese documento).
- **Sin conexión:** el celular guarda una copia de las tarjetas activas con `dueOn` de hoy o anterior (`GET /flashcards?due=true`). Las respuestas «La sabía» y «No la sabía» quedan en cola y se envían al volver la conexión, en orden. Si una tarjeta ya no existe (`404`) o volvió a borrador (`409`), se descarta esa respuesta. El servidor calcula la fecha al recibirla, así que si se envía otro día la siguiente fecha se cuenta desde ese día.
- **Más adelante (opcional):** reformular preguntas con IA si se vuelven repetitivas.

### 7.9 Pendiente

Estados de carga y los vacíos y de error fuera de Moodle; y el sitio de Documentos y Asistente IA en la navegación. Para avisar en el celular habrá que programar notificaciones locales: la API solo guarda la antelación.
