import { useEffect, useState } from 'react'
import * as tasksApi from '../api/tasks'
import { errorMessage } from '../api/client'
import type { Task, TaskFormValues } from '../types'

// =============================================================================
// useTasks — un HOOK PROPIO, ahora conectado a la API
// =============================================================================
// Un hook es una función cuyo nombre empieza con "use" y que puede usar otros
// hooks (useState, useEffect...). Sirve para sacar la LÓGICA de los
// componentes: ellos solo muestran cosas, y aquí vive "qué se puede hacer con
// las tareas".
//
// Antes este archivo guardaba las tareas en un array en memoria. Ahora cada
// acción llama al backend y, SOLO si responde bien, actualiza el estado local
// con lo que devolvió el servidor (que es quien genera id y fechas). Los
// componentes casi no se enteraron del cambio: esa era la idea.
// -----------------------------------------------------------------------------

export function useTasks() {
  // `useState<Task[]>([])`: lo que va entre < > es el TIPO del estado. Sin esto
  // TypeScript pensaría que `[]` es una lista de "nada" (never[]).
  const [tasks, setTasks] = useState<Task[]>([])
  // true mientras llega la primera respuesta; sirve para mostrar "Cargando...".
  const [loading, setLoading] = useState(true)
  // Mensaje del último error ('' = sin error). Lo muestra App.
  const [error, setError] = useState('')

  // --- CARGA INICIAL -------------------------------------------------------
  // useEffect ejecuta código DESPUÉS de dibujar el componente: es el sitio
  // para "efectos secundarios" como pedir datos a un servidor. El array `[]`
  // del final son las dependencias: vacío = solo al montar el componente.
  //
  // ¿Por qué `ignore`? En desarrollo, <StrictMode> monta, desmonta y vuelve a
  // montar los componentes para detectar fallos, así que el efecto corre dos
  // veces. La función que devolvemos (la "limpieza") marca la primera
  // petición como obsoleta para que no pise el estado.
  useEffect(() => {
    let ignore = false

    tasksApi
      .getTasks()
      .then((data) => {
        if (!ignore) setTasks(data)
      })
      .catch((err: unknown) => {
        if (!ignore) setError(errorMessage(err))
      })
      .finally(() => {
        if (!ignore) setLoading(false)
      })

    return () => {
      ignore = true
    }
  }, [])

  // Ejecuta una acción contra la API y centraliza el manejo de errores.
  // Devuelve true si salió bien, para que quien llama sepa si, por ejemplo,
  // debe limpiar el formulario o mantener lo que escribió el usuario.
  async function run(action: () => Promise<void>): Promise<boolean> {
    try {
      await action()
      setError('')
      return true
    } catch (err) {
      setError(errorMessage(err))
      return false
    }
  }

  // --- CREAR ---------------------------------------------------------------
  function addTask(values: TaskFormValues) {
    return run(async () => {
      const created = await tasksApi.createTask(values)
      // El estado de React es INMUTABLE: creamos un array NUEVO con la tarea
      // del servidor delante, en vez de usar push.
      setTasks((prev) => [created, ...prev])
    })
  }

  // --- ACTUALIZAR ----------------------------------------------------------
  function updateTask(id: string, values: TaskFormValues) {
    return run(async () => {
      const updated = await tasksApi.updateTask(id, values)
      // Reemplazamos la tarea por la versión del servidor; las demás igual.
      setTasks((prev) => prev.map((task) => (task.id === id ? updated : task)))
    })
  }

  // --- MARCAR COMO HECHA / DESHACER ---------------------------------------
  function toggleCompleted(id: string) {
    return run(async () => {
      const toggled = await tasksApi.toggleTask(id)
      setTasks((prev) => prev.map((task) => (task.id === id ? toggled : task)))
    })
  }

  // --- BORRAR --------------------------------------------------------------
  function deleteTask(id: string) {
    return run(async () => {
      await tasksApi.deleteTask(id)
      setTasks((prev) => prev.filter((task) => task.id !== id))
    })
  }

  return { tasks, loading, error, addTask, updateTask, toggleCompleted, deleteTask }
}
