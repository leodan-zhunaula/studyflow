// =============================================================================
// hooks/useServerStatus.ts — Estado de la conexión con el servidor
// =============================================================================
// Un HOOK propio es una función que empieza por `use` y combina otros hooks
// (useState, useEffect...) para que un componente lo use en una línea:
//   const server = useServerStatus({ onReconnect: reload })
//
// Qué hace:
//   1. Pregunta al servidor al montar y luego cada `intervalMs` (30 s).
//   2. Vuelve a preguntar en cuanto el navegador avisa de que recuperó la red
//      (evento 'online') o cuando vuelves a la pestaña.
//   3. Si pasa de «sin conexión» a «conectado», llama a `onReconnect` para
//      recargar los datos (las tareas que se ven podrían estar desactualizadas).
//
// `online` tiene TRES valores a propósito: null = aún no lo sabemos (primera
// comprobación en curso), true = conectado, false = sin conexión. Así la
// interfaz no muestra «sin conexión» durante el primer instante de carga.
// -----------------------------------------------------------------------------

import { useCallback, useEffect, useRef, useState } from 'react'
import { SERVER_UNREACHABLE_EVENT } from '../api/client'
import { checkServerHealth } from '../api/health'

export interface ServerStatus {
  online: boolean | null
  // Hora de la última respuesta correcta (para «Mostramos tus tareas de las 18:40»).
  lastOnlineAt: Date | null
  checking: boolean
  // Comprobar ahora (botón «Reintentar»). Devuelve si hay conexión.
  retry: () => Promise<boolean>
}

interface Options {
  intervalMs?: number
  onReconnect?: () => unknown
  now?: () => Date
}

export function useServerStatus({ intervalMs = 30_000, onReconnect, now = () => new Date() }: Options = {}): ServerStatus {
  const [online, setOnline] = useState<boolean | null>(null)
  const [lastOnlineAt, setLastOnlineAt] = useState<Date | null>(null)
  const [checking, setChecking] = useState(false)

  // useRef guarda un valor que sobrevive entre renders SIN provocar uno nuevo.
  // Lo usamos para recordar el estado anterior y la última versión de
  // `onReconnect` sin tener que reiniciar el intervalo cada vez que cambian.
  const previous = useRef<boolean | null>(null)
  const onReconnectRef = useRef(onReconnect)
  const nowRef = useRef(now)
  useEffect(() => {
    onReconnectRef.current = onReconnect
    nowRef.current = now
  })

  // Aplica el resultado de una comprobación al estado. Va aparte de la
  // petición (igual que en useTasks) para que el efecto solo «pida» y el
  // estado se actualice cuando llega la respuesta.
  const apply = useCallback((healthy: boolean): boolean => {
    setOnline(healthy)
    if (healthy) setLastOnlineAt(nowRef.current())
    if (healthy && previous.current === false) void onReconnectRef.current?.()
    previous.current = healthy
    return healthy
  }, [])

  useEffect(() => {
    // `ignore`: si el componente se desmonta con una comprobación en vuelo, su
    // respuesta ya no debe tocar el estado (mismo patrón que useTasks).
    let ignore = false
    const run = () => {
      checkServerHealth().then((healthy) => {
        if (!ignore) apply(healthy)
      })
    }
    run()
    const timer = setInterval(run, intervalMs)
    const onVisible = () => {
      if (document.visibilityState === 'visible') run()
    }
    window.addEventListener('online', run)
    // Una petición acaba de fallar por red: se comprueba ya, sin esperar al sondeo.
    window.addEventListener(SERVER_UNREACHABLE_EVENT, run)
    window.addEventListener('offline', run)
    document.addEventListener('visibilitychange', onVisible)
    // La función que devuelve un useEffect es la LIMPIEZA: React la ejecuta al
    // desmontar. Sin ella, el intervalo seguiría vivo para siempre.
    return () => {
      ignore = true
      clearInterval(timer)
      window.removeEventListener('online', run)
      window.removeEventListener(SERVER_UNREACHABLE_EVENT, run)
      window.removeEventListener('offline', run)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [apply, intervalMs])

  // «Reintentar» manual: solo aquí se enciende `checking` (para desactivar el botón).
  const retry = useCallback(async (): Promise<boolean> => {
    setChecking(true)
    const healthy = await checkServerHealth()
    setChecking(false)
    return apply(healthy)
  }, [apply])

  return { online, lastOnlineAt, checking, retry }
}
