import { useEffect, useState } from 'react'
import { getMoodleStatus, syncMoodle, type SyncSummary } from '../api/moodle'
import type { Subject, Task } from '../types'
import { describeSummary } from '../utils/moodleSummary'
import { TaskList } from './TaskList'

// =============================================================================
// MoodleSyncPage — página de pruebas de la importación desde Moodle
// =============================================================================
// PROPS (las "entradas" del componente, como los argumentos de una función):
//   tasks / subjects  → lo que ya sabe App; mostramos solo las tareas de Moodle.
//   onSynced          → función que App nos da para recargar tareas y materias
//                       después de sincronizar. Nosotros AVISAMOS, App decide.
//   onToggle/onEdit/onDelete → se pasan tal cual a la lista de tareas.
//
// ESTADO LOCAL (useState): lo que solo importa a esta página (¿está
// sincronizando?, ¿cuál fue el resultado?). No hace falta subirlo a App.
// -----------------------------------------------------------------------------

interface MoodleSyncPageProps {
  tasks: Task[]
  subjects: Subject[]
  onSynced: () => Promise<unknown>
  onToggle: (id: string) => void
  onEdit: (task: Task) => void
  onDelete: (id: string) => void
}

// Resultado de la última pulsación: o un resumen, o un error legible.
type Outcome = { kind: 'summary'; summary: SyncSummary } | { kind: 'error'; message: string }

export function MoodleSyncPage({ tasks, subjects, onSynced, onToggle, onEdit, onDelete }: MoodleSyncPageProps) {
  // null = todavía no sabemos si el backend tiene la URL de Moodle configurada.
  const [configured, setConfigured] = useState<boolean | null>(null)
  const [syncing, setSyncing] = useState(false)
  const [outcome, setOutcome] = useState<Outcome | null>(null)

  useEffect(() => {
    let ignore = false
    getMoodleStatus().then((result) => {
      if (!ignore) setConfigured(result.ok ? result.value.configured : null)
    })
    return () => {
      ignore = true
    }
  }, [])

  async function handleSync() {
    setSyncing(true)
    setOutcome(null)
    const result = await syncMoodle()
    if (result.ok) {
      // Solo recargamos si hubo cambios: así "no hay tareas nuevas" es instantáneo.
      if (result.value.created > 0) await onSynced()
      setOutcome({ kind: 'summary', summary: result.value })
    } else {
      setOutcome({ kind: 'error', message: result.error.message })
    }
    setSyncing(false)
  }

  const moodleTasks = tasks.filter((task) => task.source === 'moodle')

  return (
    <section className="max-w-3xl space-y-5" aria-labelledby="moodle-title">
      <div className="glass rounded-3xl p-5 space-y-4">
        <div>
          <h3 id="moodle-title" className="text-sm font-semibold text-white">
            Sincronizar con Moodle
          </h3>
          <p className="mt-1 text-xs text-slate-400">
            Trae tareas, foros y cuestionarios de tu calendario de Moodle. Lo que ya está registrado no se vuelve a crear.
          </p>
        </div>

        {configured === false && (
          <p role="status" className="text-xs text-amber-200">
            El backend no tiene configurado el calendario. Define <code className="font-mono">MOODLE_ICAL_URL</code> en{' '}
            <code className="font-mono">backend/.env</code> y reinicia el servidor.
          </p>
        )}

        <button
          type="button"
          onClick={handleSync}
          disabled={syncing || configured === false}
          className="px-4 py-2 rounded-full text-xs font-semibold text-white bg-gradient-to-r from-blue-600/80 to-cyan-500/80 shadow-md shadow-blue-500/20 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
        >
          {syncing ? 'Sincronizando...' : 'Sincronizar ahora'}
        </button>

        {outcome?.kind === 'summary' && (
          <p role="status" className="text-xs text-emerald-200">
            {describeSummary(outcome.summary)}
          </p>
        )}
        {outcome?.kind === 'error' && (
          <p role="alert" className="text-xs text-rose-200">
            {outcome.message}
          </p>
        )}
      </div>

      <div className="space-y-2.5">
        <h3 className="label-mono text-slate-500">Importadas desde Moodle ({moodleTasks.length})</h3>
        <TaskList
          tasks={moodleTasks}
          subjects={subjects}
          onToggle={onToggle}
          onEdit={onEdit}
          onDelete={onDelete}
          emptyMessage="Aún no has importado nada. Pulsa «Sincronizar ahora»."
        />
      </div>
    </section>
  )
}
