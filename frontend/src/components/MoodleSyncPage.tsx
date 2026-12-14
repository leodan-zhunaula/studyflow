import { useEffect, useState } from 'react'
import { getMoodleStatus, syncMoodle, type MoodleStatus, type SyncSummary } from '../api/moodle'
import * as tasksApi from '../api/tasks'
import type { ArchivedTask, Subject, Task } from '../types'
import { describeDetails, describeSummary, hasChanges } from '../utils/moodleSummary'
import { ArchivedTasks } from './ArchivedTasks'
import { TaskList } from './TaskList'
import { Badge } from './Badge'
import { primaryButtonClass } from './ui'

// =============================================================================
// MoodleSyncPage — página de pruebas de la importación desde Moodle
// =============================================================================
// PROPS (las "entradas" del componente, como los argumentos de una función):
//   tasks / subjects  → lo que ya sabe App; mostramos solo las tareas de Moodle.
//   onSynced          → función que App nos da para recargar tareas y materias
//                       después de sincronizar. Nosotros AVISAMOS, App decide.
//   onToggle/onEdit/onDelete/onOpen → se pasan tal cual a la lista de tareas.
//
// ESTADO LOCAL (useState): lo que solo importa a esta página (¿está
// sincronizando?, ¿cuál fue el resultado?, las tareas archivadas). No hace
// falta subirlo a App: las archivadas solo se ven aquí.
// -----------------------------------------------------------------------------

interface MoodleSyncPageProps {
  tasks: Task[]
  subjects: Subject[]
  onSynced: () => Promise<unknown>
  // Se llama tras CADA intento de sincronizar (bien o mal): el estado de la
  // conexión (última sincronización, eventos, último error) cambió en el servidor.
  onSyncAttempted?: () => Promise<unknown>
  onToggle: (id: string) => void
  onEdit: (task: Task) => void
  onDelete: (id: string) => void
  onOpen: (task: Task) => void
}

// Resultado de la última pulsación: o un resumen, o un error legible.
type Outcome = { kind: 'summary'; summary: SyncSummary } | { kind: 'error'; message: string }

export function MoodleSyncPage({ tasks, subjects, onSynced, onSyncAttempted, onToggle, onEdit, onDelete, onOpen }: MoodleSyncPageProps) {
  // null = todavía no sabemos cómo está configurado el backend (o no respondió).
  const [status, setStatus] = useState<MoodleStatus | null>(null)
  const [syncing, setSyncing] = useState(false)
  const [outcome, setOutcome] = useState<Outcome | null>(null)
  const [archived, setArchived] = useState<ArchivedTask[]>([])
  // Error de confirmar o borrar una archivada ('' = ninguno).
  const [archiveError, setArchiveError] = useState('')

  useEffect(() => {
    let ignore = false
    getMoodleStatus().then((result) => {
      if (!ignore) setStatus(result.ok ? result.value : null)
    })
    tasksApi.getArchivedTasks().then((result) => {
      if (!ignore && result.ok) setArchived(result.value)
    })
    return () => {
      ignore = true
    }
  }, [])

  async function reloadArchived() {
    const result = await tasksApi.getArchivedTasks()
    if (result.ok) setArchived(result.value)
  }

  async function handleSync() {
    setSyncing(true)
    setOutcome(null)
    const result = await syncMoodle()
    if (result.ok) {
      // Solo recargamos si hubo cambios: así "no hay tareas nuevas" es instantáneo.
      if (hasChanges(result.value)) await Promise.all([onSynced(), reloadArchived()])
      setOutcome({ kind: 'summary', summary: result.value })
    } else {
      setOutcome({ kind: 'error', message: result.error.message })
    }
    await onSyncAttempted?.()
    setSyncing(false)
  }

  // Confirmar: sale del archivo y vuelve a la lista de App (por eso onSynced).
  async function handleConfirm(id: string) {
    const result = await tasksApi.confirmTask(id)
    if (!result.ok) {
      setArchiveError(result.error.message)
      return
    }
    setArchiveError('')
    setArchived((prev) => prev.filter((task) => task.id !== id))
    await onSynced()
  }

  async function handleDeleteArchived(id: string) {
    if (!window.confirm('¿Borrar esta tarea? No se volverá a importar de Moodle.')) return
    const result = await tasksApi.deleteTask(id)
    if (!result.ok) {
      setArchiveError(result.error.message)
      return
    }
    setArchiveError('')
    setArchived((prev) => prev.filter((task) => task.id !== id))
  }

  const moodleTasks = tasks.filter((task) => task.source === 'moodle')
  // Sin calendario, o con una URL que el backend no permite: no se puede sincronizar.
  const unavailable = status !== null && (!status.configured || status.problem !== null)

  return (
    <section className="max-w-3xl space-y-5" aria-labelledby="moodle-title">
      <div className="rounded-lg border border-border-subtle bg-bg-surface p-5 shadow-sm space-y-4">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h3 id="moodle-title" className="text-label-strong text-text-primary">
              Sincronizar con Moodle
            </h3>
            {status?.mode === 'sample' && (
              <Badge tone="warning">
                Datos de ejemplo
              </Badge>
            )}
            {status?.mode === 'real' && (
              <Badge tone="success">
                Calendario real
              </Badge>
            )}
          </div>
          <p className="mt-1 text-body-small text-text-secondary">
            Trae tareas, foros y cuestionarios de tu calendario de Moodle. Lo que ya está registrado se actualiza con
            los datos de Moodle (tu prioridad y si está completada se conservan), lo que borraste no se vuelve a crear, y
            lo que desaparece del calendario pasa a «Archivadas» para que lo revises.
          </p>
        </div>

        {status?.configured === false && (
          <p role="status" className="text-body-small text-status-warning-text">
            El backend no tiene configurado el calendario. Define <code className="font-mono">MOODLE_ICAL_URL</code> en{' '}
            <code className="font-mono">backend/.env</code> y reinicia el servidor.
          </p>
        )}
        {status?.problem && (
          <p role="alert" className="text-body-small text-status-danger-text">
            {status.problem} Revisa <code className="font-mono">MOODLE_ICAL_URL</code> en{' '}
            <code className="font-mono">backend/.env</code>.
          </p>
        )}

        <button
          type="button"
          onClick={handleSync}
          disabled={syncing || unavailable}
          aria-busy={syncing}
          className={primaryButtonClass}
        >
          {syncing ? 'Sincronizando...' : 'Sincronizar ahora'}
        </button>

        {outcome?.kind === 'summary' && (
          <div role="status" className="text-body-small text-status-success-text space-y-0.5">
            <p>{describeSummary(outcome.summary)}</p>
            <p className="text-text-secondary">{describeDetails(outcome.summary)}</p>
          </div>
        )}
        {outcome?.kind === 'error' && (
          <p role="alert" className="text-body-small text-status-danger-text">
            {outcome.message}
          </p>
        )}
      </div>

      <div className="space-y-2.5">
        <h3 className="text-overline uppercase text-text-muted">Importadas desde Moodle ({moodleTasks.length})</h3>
        <TaskList
          tasks={moodleTasks}
          subjects={subjects}
          onToggle={onToggle}
          onEdit={onEdit}
          onDelete={onDelete}
          onOpen={onOpen}
          emptyMessage="Aún no has importado nada. Pulsa «Sincronizar ahora»."
        />
      </div>

      {archiveError && (
        <p role="alert" className="text-body-small text-status-danger-text">
          {archiveError}
        </p>
      )}
      <ArchivedTasks tasks={archived} subjects={subjects} onConfirm={handleConfirm} onDelete={handleDeleteArchived} />
    </section>
  )
}
