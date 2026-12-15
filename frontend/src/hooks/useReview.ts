import { useCallback, useEffect, useRef, useState } from 'react'
import type { ApiResult } from '../api/client'
import { getReviewItems, resolveReviewItem, type ResolveResult, type ReviewAction, type ReviewItem } from '../api/review'
import { getTask } from '../api/tasks'
import type { Task } from '../types'

// =============================================================================
// useReview — los avisos de Revisión y las tareas a las que se refieren
// =============================================================================
// Un aviso solo trae los ids de sus tareas (`taskId`, `otherTaskId`). Para dibujarlo
// hacen falta los datos: se toman de la lista de tareas que ya tiene App y, para las que
// NO están allí, se piden con GET /tasks/:id. Eso pasa siempre con «Ya no está en
// Moodle»: el backend esconde esas tareas de GET /tasks mientras el aviso está abierto.
//
// Al resolver un aviso la tarea puede aparecer, cambiar o desaparecer, y los contadores
// del menú cambian: por eso se avisa a App con `onResolved` para que recargue.
// -----------------------------------------------------------------------------

interface UseReviewOptions {
  tasks: Task[]
  onResolved?: () => Promise<unknown>
}

export function useReview({ tasks, onResolved }: UseReviewOptions) {
  const [items, setItems] = useState<ReviewItem[]>([])
  const [extraTasks, setExtraTasks] = useState<Record<string, Task>>({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  // La lista de tareas de App más reciente. `load` se crea UNA vez (dependencias vacías) y, si leyera
  // `tasks` directamente, vería la lista del primer render: una tarea que se ocultó DESPUÉS (porque una
  // sincronización la marcó «ya no está») parecería «conocida», no se pediría con GET /tasks/:id y la
  // tarjeta diría «Tarea no disponible» (hallazgo de la QA de persistencia, 2026-12-15).
  const tasksRef = useRef(tasks)
  useEffect(() => {
    tasksRef.current = tasks
  })
  // Aviso que se está resolviendo ahora mismo: sus botones se desactivan (un doble clic
  // enviaría dos peticiones; la segunda recibiría 409).
  const [busyId, setBusyId] = useState<string | null>(null)

  const load = useCallback(async () => {
    const result = await getReviewItems()
    if (!result.ok) {
      setError(result.error.message)
      setLoading(false)
      return
    }
    setError('')
    setItems(result.value)

    // Las tareas que App no conoce (las ocultas por «Ya no está») se piden una a una.
    const known = new Set(tasksRef.current.map((t) => t.id))
    const wanted = new Set<string>()
    for (const item of result.value) {
      for (const id of [item.taskId, item.otherTaskId]) if (id && !known.has(id)) wanted.add(id)
    }
    const fetched = await Promise.all([...wanted].map((id) => getTask(id)))
    const found: Record<string, Task> = {}
    for (const r of fetched) if (r.ok) found[r.value.id] = r.value
    setExtraTasks((prev) => ({ ...prev, ...found }))
    setLoading(false)
  }, [])

  useEffect(() => {
    // Lectura inicial: `load` cambia el estado cuando llega la respuesta (un efecto «de datos»).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load()
  }, [load])

  // La versión de App manda (es más reciente); la pedida aparte es el plan B.
  const taskFor = useCallback(
    (id: string | null): Task | undefined => (id ? (tasks.find((t) => t.id === id) ?? extraTasks[id]) : undefined),
    [tasks, extraTasks],
  )

  async function resolve(item: ReviewItem, action: ReviewAction): Promise<ApiResult<ResolveResult>> {
    setBusyId(item.id)
    const result = await resolveReviewItem(item.id, action)
    if (result.ok) {
      setItems((prev) => prev.filter((i) => i.id !== item.id))
      await onResolved?.()
    } else if (result.error.status === 404 || result.error.status === 409) {
      // «No existe» o «ya resuelto»: otro dispositivo/pestaña lo resolvió. Lo quitamos de la
      // pantalla para no dejar un aviso que ya no se puede atender.
      setItems((prev) => prev.filter((i) => i.id !== item.id))
    }
    setBusyId(null)
    return result
  }

  return { items, loading, error, busyId, taskFor, resolve, reload: load }
}
