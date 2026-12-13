import { useEffect, useState } from 'react'
import { getSettings, updateSettings } from '../api/settings'
import type { ApiResult } from '../api/client'
import { DEFAULT_SETTINGS, type Settings } from '../settings/types'
import type { SettingsContextValue } from '../settings/SettingsContext'

// =============================================================================
// useSettings — carga y guarda los ajustes de la cuenta
// =============================================================================
// Las pantallas de Configuración dicen «Se guarda automáticamente»: cada cambio
// se envía al momento (solo el campo que cambió) y la pantalla lo refleja SIN
// esperar al servidor ("actualización optimista"). Si el servidor lo rechaza, se
// vuelve al valor anterior y se muestra su mensaje: así la interfaz nunca queda
// mostrando algo que no está guardado.
// -----------------------------------------------------------------------------
export function useSettings(): SettingsContextValue {
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let ignore = false
    getSettings().then((result) => {
      if (ignore) return
      if (result.ok) setSettings(result.value)
      else setError(result.error.message)
      setLoading(false)
    })
    return () => {
      ignore = true
    }
  }, [])

  async function update(patch: Partial<Settings>): Promise<ApiResult<Settings>> {
    const previous = settings
    setSettings({ ...settings, ...patch }) // optimista
    setError('')
    const result = await updateSettings(patch)
    if (result.ok) {
      setSettings(result.value) // el servidor manda (p. ej. pone autoDeleteDays en null)
    } else {
      setSettings(previous) // rollback
      setError(result.error.message)
    }
    return result
  }

  return { settings, loading, error, update }
}
