import { useState } from 'react'
import type { Task, TaskFormValues } from '../types'

// =============================================================================
// useTasks — un HOOK PROPIO
// =============================================================================
// Un hook es una función cuyo nombre empieza con "use" y que puede usar otros
// hooks (useState, etc.). Sirve para sacar la LÓGICA de los componentes y
// reutilizarla. Así los componentes solo se ocupan de mostrar cosas, y aquí
// vive "qué se puede hacer con las tareas". Esa separación se parece a la que
// haremos en el backend (rutas / servicios).
//
// IMPORTANTE: más adelante, cuando exista la API, solo cambiaremos el interior
// de este archivo (en vez de tocar un array llamaremos al servidor) y los
// componentes casi no se enterarán.
// -----------------------------------------------------------------------------

export function useTasks() {
  // useState guarda un valor que, al cambiar, hace que React vuelva a dibujar
  // el componente. Devuelve un par: [valor actual, función para cambiarlo].
  //
  // `useState<Task[]>([])`: lo que va entre < > es el TIPO del estado. Sin esto
  // TypeScript pensaría que `[]` es una lista de "nada" (never[]) y no te
  // dejaría meter tareas. Se lee: "estado de tipo lista de Task, que empieza vacía".
  const [tasks, setTasks] = useState<Task[]>([])

  // --- CREAR ---------------------------------------------------------------
  function addTask(values: TaskFormValues) {
    const now = new Date().toISOString()

    const newTask: Task = {
      // `...values` copia (esparce) los campos del formulario dentro del nuevo
      // objeto: title, description, subjectId, priority y dueDate.
      ...values,
      id: crypto.randomUUID(), // identificador único generado por el navegador
      completed: false,
      createdAt: now,
      updatedAt: now,
    }

    // REGLA DE ORO: el estado de React es INMUTABLE. Nunca hagas
    // `tasks.push(newTask)`: eso modifica el array original y React no
    // detecta el cambio (compara referencias), así que no redibuja.
    // En su lugar creamos un array NUEVO: lo viejo + lo nuevo.
    //
    // `(prev) => ...` es una "actualización funcional": React nos da el valor
    // más reciente del estado como `prev`. Es la forma segura cuando el nuevo
    // valor depende del anterior.
    setTasks((prev) => [newTask, ...prev])
  }

  // --- ACTUALIZAR ----------------------------------------------------------
  function updateTask(id: string, values: TaskFormValues) {
    setTasks((prev) =>
      // `map` recorre la lista y devuelve una lista NUEVA del mismo tamaño.
      // La tarea cuyo id coincide se reemplaza por una copia con los datos
      // nuevos; las demás se dejan tal cual.
      prev.map((task) =>
        task.id === id
          ? { ...task, ...values, updatedAt: new Date().toISOString() }
          : task,
      ),
    )
  }

  // --- MARCAR COMO HECHA / DESHACER ---------------------------------------
  function toggleCompleted(id: string) {
    setTasks((prev) =>
      prev.map((task) =>
        task.id === id
          ? { ...task, completed: !task.completed, updatedAt: new Date().toISOString() }
          : task,
      ),
    )
  }

  // --- BORRAR --------------------------------------------------------------
  function deleteTask(id: string) {
    // `filter` devuelve una lista NUEVA con solo las tareas que cumplen la
    // condición: aquí, todas menos la que queremos borrar.
    setTasks((prev) => prev.filter((task) => task.id !== id))
  }

  // Devolvemos un objeto con lo que los componentes pueden usar. Quien llame
  // al hook escribe: const { tasks, addTask } = useTasks()
  return { tasks, addTask, updateTask, toggleCompleted, deleteTask }
}
