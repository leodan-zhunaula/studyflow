# Informe de usabilidad — Módulo 2: ajustes y conexión con Moodle

Fecha: 2026-12-12 · Quién: Claude (frontend) · Versión probada: rama `feature/frontend`, con datos simulados (`VITE_USE_MOCKS` activo).

## Cómo se probó

- **Recorrido real** de las 4 tareas en Chrome (escritorio 1366 px), con ratón y con teclado, comparando con las pantallas de Figma 14, 15, 19, 20, 21 y 28.
- **Móvil:** la app dentro de un marco de 390 px (emulación; **no** se probó en un teléfono real).
- **Contraste AA:** automático, en `frontend/src/styles/contrast.test.ts` (4 combinaciones de tema y acento) más la revisión de cada par nuevo de esta pantalla.
- **Teclado y lector de pantalla:** pruebas de componentes (roles, `aria-*`, foco) y recorrido manual con Tab/Intro/Esc. **No** se probó con un lector de pantalla real (NVDA, VoiceOver): lo dicho aquí sobre lectores se basa en la semántica y en los anuncios (`role="status"`), no en haberlos escuchado.
- **Seguridad de la URL:** tras guardar una URL con un token de prueba se buscó ese token en el DOM, `localStorage`, `sessionStorage`, la URL de la página y las peticiones de red: **no aparece en ninguno**.

## Resultado por tarea

| # | Tarea | Resultado | Pasos (teclado) |
|---|---|---|---|
| 1 | **Conectar Moodle** | Correcto tras corregir F1 y F4 | Configuración → Sincronización → escribir la URL → Intro. El foco pasa a «Probar conexión» |
| 2 | **Cambiar URL** | Correcto tras corregir F1, F3 | «Cambiar URL» → el foco entra en el campo vacío → escribir → Intro. Esc o «Cancelar» conservan la anterior |
| 3 | **Desconectar** | Correcto tras corregir F2, F3 | «Desconectar» → el foco entra en «Cancelar» (la opción segura) → Tab → «Desconectar». Esc cancela. Al terminar, el foco va al campo vacío |
| 4 | **Configurar recordatorios** | Correcto tras corregir F5, F8 | Notificaciones → «Cuánto antes» → hora específica o ventana. Una ventana al revés se rechaza con un mensaje |

## Fallos y fricciones encontrados

| ID | Gravedad | Qué pasaba | Estado |
|---|---|---|---|
| F1 | Alta | Tras «Cambiar URL» el campo no recibía el foco: lo que se escribía se perdía y el teclado quedaba perdido | **Corregido** (foco al campo; Esc cancela; al cancelar vuelve a «Cambiar URL») |
| F2 | Alta | Los diálogos no gestionaban el foco: el de «Desconectar» se abría y el foco seguía detrás | **Corregido** en `Modal`: el foco entra (primer control que no es la X), Tab se queda dentro y al cerrar vuelve a quien lo abrió. Beneficia a todos los diálogos |
| F3 | Media | Tras desconectar, el diálogo devolvía el foco a un botón que ya era otro | **Corregido**: solo se devuelve el foco si nadie más lo pidió |
| F4 | Media | Guardar o desconectar no se anunciaba a un lector de pantalla | **Corregido**: región `role="status"` siempre presente; anuncia el dominio, nunca la URL |
| F5 | Media | Los selectores de Notificaciones se estiraban a todo el ancho (`w-full` y `w-auto` se pisan según el orden del CSS) | **Corregido**: cada variante de campo trae su ancho (`ui.ts`) |
| F6 | Media | En móvil la página se ensanchaba (cuadrícula sin `minmax`) y el submenú se cortaba | **Corregido**: `grid-cols-1` y pestañas que se parten en varias filas |
| F7 | Media | El interruptor apagado tenía 1,7:1 de contraste (WCAG 1.4.11 pide 3:1) | **Corregido**: usa `border/field` |
| F8 | Baja | Una ventana horaria inválida no decía qué seguía guardado | **Corregido**: «Sigue guardada la ventana 08:00–21:00» |
| F9 | Baja | El tooltip se cerraba al pulsarlo si ya estaba abierto por el ratón | **Corregido** |
| P1 | Baja | A menos de ~1400 px los cuatro botones de la conexión se parten en dos filas (Figma los muestra en una) | Abierto: aceptable, no bloquea |
| P2 | Info | «Sincronizar al abrir la app», los recordatorios y la prioridad por cercanía solo se **guardan**: su efecto depende del backend (hitos 3 y 6) | Abierto: dependencia del backend |
| P3 | Info | «Probar conexión» y «Guardar» usan un mock: siempre devuelven 24 eventos y solo validan que la URL sea https y parezca un calendario | Abierto hasta conectar el backend real |
| P4 | Info | El permiso de notificaciones del navegador sí es real, pero no se generan avisos hasta el hito 6 | Abierto |

## Contraste, teclado y móvil

- **Contraste AA:** sin fallos en las 4 combinaciones. Pares nuevos revisados: texto de los badges «Próximamente» (`warning-text` sobre `warning-soft`), `accent-text` sobre `accent-soft` (tarjetas elegidas y pestañas), texto de los mensajes de error y de éxito, tooltip (texto invertido sobre `text-primary`) y la pista del interruptor.
- **Teclado:** todo se puede hacer sin ratón. Orden de Tab lógico, anillo de foco de 3 px siempre visible, Esc cierra diálogos, tooltip y panel de ayuda. Los interruptores se activan con Espacio e Intro.
- **Móvil (390 px):** sin desplazamiento horizontal de la página; objetivos táctiles de 44 px en botones, interruptores, campos y pestañas; los controles pasan debajo del texto en cada fila.

## Qué no se cubrió

Lector de pantalla real, dispositivos físicos, Safari y Firefox, y usuarios reales. Conviene repetir el recorrido cuando exista el backend de ajustes y de conexión (cambia `VITE_USE_MOCKS`).
