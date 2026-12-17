import { useEffect, useRef } from 'react'
import type { SettingsContextValue } from '../settings/SettingsContext'
import { timezonePatch } from '../utils/timezone'

// Sincroniza la zona del navegador con `Settings.timezone` (Q-11). Coordina cuándo; la decisión de si
// hace falta está en utils/timezone.ts y el HTTP en api/settings.ts (vía `update`).
//
// Reglas para no escribir algo equivocado:
//   · No hace nada hasta que los ajustes REALES llegaron: mientras cargan, `settings.timezone` es el valor
//     de fábrica y compararlo con el del navegador mandaría un cambio que nadie pidió.
//   · Si la lectura de ajustes falló (`error` al terminar de cargar), tampoco: no se sabe cuál es la de la cuenta.
//   · Una vez por zona y sesión: si el servidor la rechaza no se reintenta en bucle.
export function useTimezoneSync({ settings, loading, error, update }: SettingsContextValue, browserZone: string | undefined = currentBrowserZone()): void {
  const attempted = useRef<string | null>(null)

  useEffect(() => {
    if (loading || error) return
    const patch = timezonePatch(browserZone, settings.timezone)
    if (!patch || attempted.current === patch.timezone) return
    attempted.current = patch.timezone
    void update(patch)
  }, [loading, error, settings.timezone, browserZone, update])
}

function currentBrowserZone(): string | undefined {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone
  } catch {
    return undefined
  }
}
