// =============================================================================
// jobs/completedPurge.job.ts — El TEMPORIZADOR del borrado de completadas (CP-011)
// =============================================================================
// Solo sabe «ejecuta esta función cada hora»; no sabe nada de tareas. Qué se borra vive en
// services/completedPurge.service.ts. Los temporizadores se inyectan para probarlo sin esperar.
// Nunca solapa dos ejecuciones y un fallo se registra sin tumbar el servidor.
// -----------------------------------------------------------------------------

export const HOUR_MS = 60 * 60 * 1000

export interface JobTimers {
  setInterval: (callback: () => void, ms: number) => unknown
  clearInterval: (handle: unknown) => void
}

export interface PurgeJobOptions {
  run: () => Promise<unknown>
  intervalMs?: number
  // Ejecutar también al arrancar (por defecto sí: si el servidor estuvo apagado, se pone al día).
  runOnStart?: boolean
  timers?: JobTimers
  onError?: (error: unknown) => void
}

export interface RunningJob {
  stop: () => void
  // Para las pruebas: ejecuta una pasada ahora (respeta la regla de no solapar).
  tick: () => Promise<void>
}

const realTimers: JobTimers = {
  setInterval: (callback, ms) => {
    const handle = setInterval(callback, ms)
    handle.unref?.() // el temporizador no mantiene vivo el proceso
    return handle
  },
  clearInterval: (handle) => clearInterval(handle as NodeJS.Timeout),
}

export function startCompletedPurgeJob({ run, intervalMs = HOUR_MS, runOnStart = true, timers = realTimers, onError = (e) => console.error('[purga] falló:', e) }: PurgeJobOptions): RunningJob {
  let running = false
  const tick = async (): Promise<void> => {
    if (running) return
    running = true
    try {
      await run()
    } catch (error) {
      onError(error)
    } finally {
      running = false
    }
  }
  const handle = timers.setInterval(() => void tick(), intervalMs)
  if (runOnStart) void tick()
  return { stop: () => timers.clearInterval(handle), tick }
}
