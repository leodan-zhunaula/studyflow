import { useState } from 'react'
import { syncMoodle, type SyncSummary } from '../api/moodle'

// =============================================================================
// useMoodleSync — el botón «Sincronizar ahora»
// =============================================================================
// Vive en App (no en la página de Moodle) porque el botón está en la CABECERA, junto
// al título, y la página de Moodle está debajo: los dos necesitan saber si se está
// sincronizando. `version` sube con cada intento (bien o mal) para que quien muestra
// avisos (Revisión) sepa que debe volver a pedirlos.
// -----------------------------------------------------------------------------

export function describeSync(summary: SyncSummary): string {
  const parts: string[] = []
  if (summary.created > 0) parts.push(`${summary.created} ${summary.created === 1 ? 'nueva' : 'nuevas'}`)
  if (summary.updated > 0) parts.push(`${summary.updated} ${summary.updated === 1 ? 'actualizada' : 'actualizadas'}`)
  const review = summary.review
  const toReview = review.missing + review.duplicate + review.changed + review.subject + review.returned
  if (toReview > 0) parts.push(`${toReview} por revisar`)
  return parts.length === 0 ? 'Sincronización completa: sin novedades.' : `Sincronización completa: ${parts.join(', ')}.`
}

export function useMoodleSync(onDone: () => Promise<unknown>) {
  const [syncing, setSyncing] = useState(false)
  const [error, setError] = useState('')
  const [announcement, setAnnouncement] = useState('')
  const [version, setVersion] = useState(0)

  async function sync(): Promise<void> {
    if (syncing) return // un doble clic no debe lanzar dos descargas (hay un límite de 10 por minuto)
    setSyncing(true)
    setError('')
    setAnnouncement('')
    const result = await syncMoodle()
    if (result.ok) setAnnouncement(describeSync(result.value))
    else setError(result.error.message)
    // Tanto si salió bien como si falló, el estado en el servidor cambió (última sincronización,
    // último error, avisos, tareas): se vuelve a leer.
    await onDone()
    setVersion((v) => v + 1)
    setSyncing(false)
  }

  return { syncing, error, announcement, version, sync }
}
