import { useEffect, useState } from 'react'
import type { ApiResult } from '../api/client'
import { disconnectMoodle, getMoodleConnection, saveMoodleUrl, testMoodleConnection } from '../api/moodleConnection'
import type { MoodleConnection } from '../settings/types'

// =============================================================================
// useMoodleConnection — estado de la conexión con Moodle
// =============================================================================
// Guarda SOLO el estado que devuelve la API (¿configurada?, dominio, último
// error…). La URL del calendario no se guarda aquí ni en ningún sitio: pasa de
// la pantalla al backend y se olvida (es de solo escritura).
// -----------------------------------------------------------------------------
export function useMoodleConnection() {
  const [connection, setConnection] = useState<MoodleConnection | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let ignore = false
    getMoodleConnection().then((result) => {
      if (ignore) return
      if (result.ok) setConnection(result.value)
      else setError(result.error.message)
      setLoading(false)
    })
    return () => {
      ignore = true
    }
  }, [])

  // Guarda (o cambia) la URL. Si el backend la rechaza, la anterior se conserva.
  async function save(url: string): Promise<ApiResult<MoodleConnection>> {
    const result = await saveMoodleUrl(url)
    if (result.ok) setConnection(result.value)
    return result
  }

  // Vuelve a pedir el estado al backend. Se usa tras «Sincronizar ahora»: la
  // sincronización cambia lastSyncAt, lastSyncEvents y lastError, y sin esto
  // Configuración › Sincronización mostraba el estado de cuando se abrió la app
  // (auditoría A-07).
  async function refresh(): Promise<void> {
    const fresh = await getMoodleConnection()
    if (fresh.ok) setConnection(fresh.value)
  }

  function test(url?: string) {
    return testMoodleConnection(url)
  }

  async function disconnect(): Promise<ApiResult<void>> {
    const result = await disconnectMoodle()
    if (result.ok) {
      const fresh = await getMoodleConnection()
      if (fresh.ok) setConnection(fresh.value)
    }
    return result
  }

  return { connection, loading, error, save, test, disconnect, refresh }
}
