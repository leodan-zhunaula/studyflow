# StudyFlow · Frontend

Primer hito: un **CRUD de tareas** (crear, listar, marcar como hecha, editar y borrar) con **React + TypeScript + Tailwind**. Los datos viven **en memoria** (`useState`): al recargar la página se pierden. Es a propósito; el backend lo resolverá en el siguiente hito.

## Cómo ejecutarlo
Necesitas Node 20 o superior (`node -v`).

```bash
cd frontend
npm install        # instala dependencias (solo la primera vez)
npm run dev        # servidor de desarrollo, abre la URL que muestra (http://localhost:5173)
npm run build      # revisa los tipos con TypeScript y genera la versión de producción
npm run lint       # análisis de código
```

## Cómo leer el código (en este orden)
1. `src/types.ts`: los tipos `Task`, `Subject`, `Priority`. Empieza aquí, es lo que más cuesta y lo que más ayuda.
2. `src/data/subjects.ts`: materias de ejemplo, fijas.
3. `src/hooks/useTasks.ts`: **hook propio** con `useState` y las cuatro operaciones del CRUD. Fíjate en la inmutabilidad (`map`, `filter`, `...spread`).
4. `src/components/TaskItem.tsx` y `TaskList.tsx`: **props** y listas con `key`.
5. `src/components/TaskForm.tsx`: formulario controlado, eventos y validación.
6. `src/App.tsx`: conecta todo y maneja el modo "editar".

Los comentarios explican el *porqué*. Antes de modificar algo, intenta **predecir** qué pasará y luego pruébalo.

## Ejercicios para ti (no están hechos)
Hazlos en una rama propia (`git checkout -b feat/mi-ejercicio`) y, si te atoras, pide pistas al Claude de tu VS Code sin pedirle la solución completa.

| # | Ejercicio | Qué practicas | Por dónde empezar |
|---|---|---|---|
| 1 | **Filtrar por materia** con un `<select>` sobre la lista | `useState`, derivar datos sin duplicar estado | Crea un estado `subjectFilter` en `App` y calcula una lista filtrada con `.filter()` antes de pasarla a `TaskList` |
| 2 | **Filtrar por estado** (todas / pendientes / hechas) | Tipos unión (`'all' \| 'pending' \| 'done'`) | Define el tipo en `types.ts` |
| 3 | **Ordenar** por fecha límite o prioridad | Orden sin mutar el array | `[...tasks].sort(...)`; ¡`sort` modifica el original, por eso se copia! |
| 4 | **Marcar tareas vencidas** (fecha pasada y no hechas) | Funciones puras, comparar fechas | Escribe una función `isOverdue(task)` y pruébala con casos límite (hoy, ayer, sin fecha) |
| 5 | **Contador** "3 pendientes, 2 hechas" | Valores derivados | Calcúlalo en `App`, no lo guardes en un estado |
| 6 | **Reemplazar `window.confirm`** por un diálogo propio | Estado de UI, accesibilidad | Un estado `taskToDelete: Task \| null` |
| 7 | **Crear materias** desde la interfaz | Mover `SUBJECTS` a un estado / hook `useSubjects` | Imita la estructura de `useTasks` |
| 8 | **Guardar en `localStorage`** | `useEffect` (tu primer efecto) | Investiga `useEffect` y cómo leer el estado inicial de `useState` con una función |

Sugerencia de orden: 1 → 2 → 5 → 4 → 3 → 6 → 7 → 8.

## Revisión con las heurísticas de Nielsen y la Gestalt
Cuando termines un ejercicio, revisa tu pantalla con la lista de `docs/producto/REQUISITOS.md`. En este código ya hay ejemplos: validación del título (prevención de errores), estado vacío (ayuda), tarjetas por tarea (región común), colores por materia (similitud).

## Qué viene después
Backend con API REST en memoria (Express + TypeScript). Este frontend dejará de usar un array local y llamará a la API; solo cambiará el interior de `useTasks`.
