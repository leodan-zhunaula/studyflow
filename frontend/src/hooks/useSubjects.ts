import { useEffect, useState } from 'react'
import { getSubjects } from '../api/subjects'
import { errorMessage } from '../api/client'
import type { Subject } from '../types'

// Carga las materias desde la API una sola vez. Mismo patrón que la carga
// inicial de useTasks (useEffect + `ignore`); míralo allí explicado.
export function useSubjects() {
  const [subjects, setSubjects] = useState<Subject[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let ignore = false

    getSubjects()
      .then((data) => {
        if (!ignore) setSubjects(data)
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

  return { subjects, loading, error }
}
