import { useEffect, useState } from 'react'
import * as subjectsApi from '../api/subjects'
import type { ApiResult } from '../api/client'
import type { Subject } from '../types'

// Mismo esquema que useTasks: la API devuelve Result y aquí solo se comprueba
// `result.ok` (sin try/catch).
export function useSubjects() {
  const [subjects, setSubjects] = useState<Subject[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let ignore = false

    subjectsApi.getSubjects().then((result) => {
      if (ignore) return
      if (result.ok) setSubjects(result.value)
      else setError(result.error.message)
      setLoading(false)
    })

    return () => {
      ignore = true
    }
  }, [])

  // Devuelve el Result tal cual (ver el comentario de `run` en useTasks).
  async function run<T>(call: Promise<ApiResult<T>>, onSuccess: (value: T) => void): Promise<ApiResult<T>> {
    const result = await call
    if (result.ok) {
      setError('')
      onSuccess(result.value)
    } else {
      setError(result.error.message)
    }
    return result
  }

  function addSubject(data: { name: string; color?: string }) {
    return run(subjectsApi.createSubject(data), (created) => setSubjects((prev) => [...prev, created]))
  }

  function updateSubject(id: string, data: { name?: string; color?: string }) {
    return run(subjectsApi.updateSubject(id, data), (updated) =>
      setSubjects((prev) => prev.map((s) => (s.id === id ? updated : s))),
    )
  }

  function deleteSubject(id: string, options?: subjectsApi.DeleteSubjectOptions) {
    return run(subjectsApi.deleteSubject(id, options), () => setSubjects((prev) => prev.filter((s) => s.id !== id)))
  }

  // Vuelve a pedir las materias (la sincronización con Moodle puede crear nuevas).
  function reload() {
    return run(subjectsApi.getSubjects(), setSubjects)
  }

  return { subjects, loading, error, addSubject, updateSubject, deleteSubject, reload }
}
