import { useEffect, useState } from 'react'
import * as tasksApi from '../api/tasks'
import type { ApiResult } from '../api/client'
import type { Task, TaskFormValues } from '../types'

// =============================================================================
// useTasks — un HOOK PROPIO, conectado a la API
// =============================================================================
// Un hook es una función cuyo nombre empieza con "use" y que puede usar otros
// hooks (useState, useEffect...). Sirve para sacar la LÓGICA de los
// componentes: ellos solo muestran cosas, y aquí vive "qué se puede hacer con
// las tareas".
//
// Cada acción llama al backend y, SOLO si responde bien, actualiza el estado
// local con lo que devolvió el servidor (que es quien genera id y fechas).
//
// Con el patrón Result ya no hay try/catch: la API devuelve { ok, value } o
// { ok, error }, y aquí solo preguntamos `result.ok`.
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

    // Ya no hace falta .catch(): getTasks NUNCA rechaza, el error viene dentro.
    tasksApi.getTasks().then((result) => {
      if (ignore) return
      if (result.ok) setTasks(result.value)
      else setError(result.error.message)
      setLoading(false)
    })

    return () => {
      ignore = true
    }
  }, [])

  // Espera el Result de una llamada a la API y centraliza qué hacer con él:
  // - error → guarda el mensaje (para el aviso de la página).
  // - ok    → limpia el error y aplica `onSuccess` con el valor.
  // Después DEVUELVE el mismo Result a quien llamó: así un formulario puede
  // cerrar el modal si salió bien o mostrar el mensaje dentro si no.
  // `<T>` es el tipo del valor: Task al crear, void al borrar, etc.
  async function run<T>(call: Promise<ApiResult<T>>, onSuccess: (value: T) => void): Promise<ApiResult<T>> {
    const result = await call
    if (result.ok) {
      setError('')
      onSuccess(result.value)
    } else {
      setError(result.error.message)
      // 404: la tarea ya no existe (otra pestaña la borró). Se vuelve a leer la lista para que la pantalla
      // deje de mostrar algo que ya no está (y se cierre el editor que la tenía abierta).
      // (`reload` limpia el error al salir bien, así que el mensaje se vuelve a poner después.)
      if (result.error.status === 404) void reload().then((r) => r.ok && setError(result.error.message))
    }
    return result
  }

  // --- CREAR ---------------------------------------------------------------
  function addTask(values: TaskFormValues) {
    // El estado de React es INMUTABLE: creamos un array NUEVO con la tarea
    // del servidor delante, en vez de usar push.
    return run(tasksApi.createTask(values), (created) => setTasks((prev) => [created, ...prev]))
  }

  // --- ACTUALIZAR ----------------------------------------------------------
  function updateTask(id: string, values: TaskFormValues & { completed?: boolean; reminders?: number[] | null; reminderAt?: string | null }) {
    // Reemplazamos la tarea por la versión del servidor; las demás igual.
    return run(tasksApi.updateTask(id, values), (updated) =>
      setTasks((prev) => prev.map((task) => (task.id === id ? updated : task))),
    )
  }

  // --- MARCAR COMO HECHA / DESHACER ---------------------------------------
  function toggleCompleted(id: string) {
    return run(tasksApi.toggleTask(id), (toggled) =>
      setTasks((prev) => prev.map((task) => (task.id === id ? toggled : task))),
    )
  }

  // --- BORRAR --------------------------------------------------------------
  function deleteTask(id: string) {
    return run(tasksApi.deleteTask(id), () => setTasks((prev) => prev.filter((task) => task.id !== id)))
  }

  // --- VOLVER A CARGAR ------------------------------------------------------
  // Pide la lista completa otra vez (p. ej. tras sincronizar con Moodle, que
  // crea tareas en el servidor sin pasar por este hook, o tras borrar una
  // materia con fusionar/dejar sin materia, que cambia muchas tareas a la vez).
  async function reload() {
    return run(tasksApi.getTasks(), setTasks)
  }

  return { tasks, loading, error, addTask, updateTask, toggleCompleted, deleteTask, reload }
}
