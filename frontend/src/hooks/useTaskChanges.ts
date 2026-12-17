import { useCallback, useEffect, useState } from 'react'
import { getTaskChanges, revertTask, type TaskChange } from '../api/taskChanges'
import type { Task } from '../types'

// =============================================================================
// useTaskChanges — historial «Mis cambios» de una tarea y la reversión (pantalla 26)
// =============================================================================
// Estados que la pantalla debe cubrir: cargando, vacío, error (con reintento) y éxito tras
// «Volver a mi versión». Habla solo con `api/taskChanges.ts`: hoy responde con un ejemplo de la
// misma forma que el contrato y mañana con el backend real, sin tocar este hook.
// -----------------------------------------------------------------------------

export function useTaskChanges(taskId: string, enabled: boolean, onReverted?: (task: Task | null) => void) {
  const [changes, setChanges] = useState<TaskChange[]>([])
  const [loading, setLoading] = useState(enabled)
  const [error, setError] = useState('')
  const [reverting, setReverting] = useState(false)
  const [reverted, setReverted] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    const result = await getTaskChanges(taskId)
    if (result.ok) {
      setChanges(result.value)
      setError('')
    } else {
      setError(result.error.message)
    }
    setLoading(false)
  }, [taskId])

  useEffect(() => {
    if (!enabled) return
    // Lectura al abrir la tarea (efecto «de datos»: cambia el estado al llegar la respuesta).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load()
  }, [enabled, load])

  // POST /tasks/:id/revert restaura de una vez todos los campos con cambios locales (CP-008).
  async function revert(): Promise<string> {
    setReverting(true)
    const result = await revertTask(taskId)
    setReverting(false)
    if (!result.ok) return result.error.message
    setReverted(true)
    onReverted?.(result.value)
    // El backend CONSERVA el historial tras revertir (la versión del estudiante se mantiene hasta que Moodle
    // vuelva a cambiar la tarea): no se supone vacío, se vuelve a leer lo que de verdad hay guardado.
    void load()
    return ''
  }

  return { changes, loading, error, reverting, reverted, reload: load, revert }
}
