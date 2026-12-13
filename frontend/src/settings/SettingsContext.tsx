import { createContext, useContext } from 'react'
import type { ApiResult } from '../api/client'
import { DEFAULT_SETTINGS, type Settings } from './types'

// =============================================================================
// settings/SettingsContext.tsx — los ajustes disponibles para toda la app
// =============================================================================
// Un CONTEXTO de React evita pasar `settings` por props a través de cada
// componente intermedio ("prop drilling"): App lo provee una vez y quien lo
// necesite (la tarjeta de tarea para el formato de hora, el formulario para la
// prioridad por defecto) lo lee con `useSettingsContext()`.
// El valor por defecto son los ajustes de fábrica: así un componente se puede
// probar o mostrar sin proveedor.
// -----------------------------------------------------------------------------

export interface SettingsContextValue {
  settings: Settings
  loading: boolean
  // Error de la última lectura o guardado ('' = ninguno).
  error: string
  // Guarda SOLO los campos enviados (PUT parcial). Devuelve el Result para que
  // quien llama pueda mostrar el error junto al campo.
  update: (patch: Partial<Settings>) => Promise<ApiResult<Settings>>
}

export const SettingsContext = createContext<SettingsContextValue>({
  settings: DEFAULT_SETTINGS,
  loading: false,
  error: '',
  update: async () => ({ ok: true, value: DEFAULT_SETTINGS }),
})

export function useSettingsContext(): SettingsContextValue {
  return useContext(SettingsContext)
}
