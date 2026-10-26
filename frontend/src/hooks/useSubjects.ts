import { useEffect, useState } from 'react'
import * as subjectsApi from '../api/subjects'
import { errorMessage } from '../api/client'
import type { Subject } from '../types'

export function useSubjects() {
  const [subjects, setSubjects] = useState<Subject[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let ignore = false

    subjectsApi
      .getSubjects()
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

  function addSubject(data: { name: string; color?: string }) {
    return run(async () => {
      const created = await subjectsApi.createSubject(data)
      setSubjects((prev) => [...prev, created])
    })
  }

  function updateSubject(id: string, data: { name?: string; color?: string }) {
    return run(async () => {
      const updated = await subjectsApi.updateSubject(id, data)
      setSubjects((prev) => prev.map((s) => (s.id === id ? updated : s)))
    })
  }

  function deleteSubject(id: string) {
    return run(async () => {
      await subjectsApi.deleteSubject(id)
      setSubjects((prev) => prev.filter((s) => s.id !== id))
    })
  }

  return { subjects, loading, error, addSubject, updateSubject, deleteSubject }
}
