import { useCallback, useEffect, useState } from 'react'
import { getStats, type TaskStats } from '../api/stats'
import type { Task } from '../types'

// Estado de la estadística histórica (CP-011): carga, error y datos. No calcula nada (eso es utils/home.ts)
// ni hace fetch directo (eso es api/stats.ts); solo coordina el estado.
//
// Se vuelve a pedir cuando cambian las tareas de una forma que mueve el contador: se completa o desmarca
// una (cambia el número de completadas) o se crea/borra una (cambia el total). `Task[]` completo no se usa
// como dependencia: cambia de identidad en cada edición de título y pediría de más.
export interface StatsState {
  stats: TaskStats | null
  loading: boolean
  error: string
  reload: () => void
}

export function useStats(tasks: Task[]): StatsState {
  const [stats, setStats] = useState<TaskStats | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)

  const completedCount = tasks.filter((t) => t.completed).length
  const totalCount = tasks.length

  useEffect(() => {
    let ignore = false // respuesta vieja que llega tarde no pisa a la nueva
    getStats().then((result) => {
      if (ignore) return
      if (result.ok) {
        setStats(result.value)
        setError('')
      } else {
        setError(result.error.message)
      }
      setLoading(false)
    })
    return () => {
      ignore = true
    }
  }, [completedCount, totalCount, attempt])

  const reload = useCallback(() => {
    setLoading(true)
    setAttempt((n) => n + 1)
  }, [])

  return { stats, loading, error, reload }
}
