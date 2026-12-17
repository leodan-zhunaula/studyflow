import { useState } from 'react'
import { PENDING, PENDING_NOTICE } from '../../api/pendingBackend'
import { useSettingsContext } from '../../settings/SettingsContext'
import type { Subject, Task } from '../../types'
import { nowDate } from '../../utils/date'
import { describeChangeMoment, describeRevertConfirm, describeTaskChange, groupByVersion } from '../../utils/taskChangeView'
import { useTaskChanges } from '../../hooks/useTaskChanges'
import { Icon } from '../Icon'
import { ConfirmDialog } from '../settings/ConfirmDialog'

// =============================================================================
// MyChanges — «Mis cambios» de una tarea importada (pantalla 26)
// =============================================================================
// Desplegable con el historial y la acción «Volver a mi versión», que restaura todos los campos
// con cambios locales juntos (sin elegir campo por campo; decisión CP-008). Cubre los cuatro
// estados: cargando, vacío, error con «Reintentar» y éxito tras revertir.
// -----------------------------------------------------------------------------

interface Props {
  task: Task
  subjects: Subject[]
  onReverted: (task: Task | null) => void
}

export function MyChanges({ task, subjects, onReverted }: Props) {
  const { settings } = useSettingsContext()
  const { changes, loading, error, reverting, reverted, reload, revert } = useTaskChanges(task.id, true, onReverted)
  const [open, setOpen] = useState(true)
  const [confirming, setConfirming] = useState(false)
  const now = nowDate()
  // Versiones, no filas: lo que cambió junto se muestra junto y el contador cuenta versiones (máx. 10).
  const versions = groupByVersion(changes)

  // El diálogo muestra el error DENTRO si falla (devolvemos el texto) y se cierra si sale bien.
  async function confirmRevert(): Promise<string> {
    const message = await revert()
    if (!message) setConfirming(false)
    return message
  }

  return (
    <section aria-label="Mis cambios" className="rounded-md border border-border-subtle">
      <div className="flex items-center justify-between gap-3 px-4 py-3">
        <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)} className="flex items-center gap-2 text-label-strong text-text-primary">
          <Icon name={open ? 'chevronUp' : 'chevronDown'} className="size-4" />
          Mis cambios
          {!loading && !error && <span className="rounded-full bg-bg-surface-hover px-1.5 text-count text-text-secondary">{versions.length}</span>}
        </button>
        <button
          type="button"
          onClick={() => setConfirming(true)}
          disabled={loading || changes.length === 0 || reverting}
          aria-busy={reverting}
          className="flex items-center gap-1.5 text-label-small text-text-secondary hover:text-accent-text disabled:opacity-50"
        >
          <Icon name="refresh" className={reverting ? 'size-4 animate-spin' : 'size-4'} />
          Volver a mi versión
        </button>
      </div>

      {open && (
        <div className="px-4 pb-3.5">
          {loading && (
            <div role="status" aria-busy="true" className="space-y-2.5">
              <span className="sr-only">Cargando tus cambios…</span>
              <span className="skeleton block h-3 w-4/5 rounded-full" />
              <span className="skeleton block h-3 w-3/5 rounded-full" />
            </div>
          )}

          {error && !loading && (
            <div role="alert" className="flex flex-wrap items-center gap-3 rounded-sm bg-status-danger-soft px-3 py-2 text-body-small text-status-danger-text">
              <span className="min-w-0 flex-1">No se pudo cargar el historial: {error}</span>
              <button type="button" onClick={() => void reload()} className="underline">
                Reintentar
              </button>
            </div>
          )}

          {/* Aviso de éxito: se queda visible aunque el historial siga ahí (el backend lo conserva). */}
          {reverted && !loading && (
            <p role="status" className="mb-2 text-body-small text-status-success-text">
              Listo: la tarea volvió a tu versión.
            </p>
          )}

          {!loading && !error && changes.length === 0 && !reverted && (
            <p role="status" className="text-body-small text-text-muted">
              Todavía no has cambiado nada de esta tarea.
            </p>
          )}

          {!loading && !error && changes.length > 0 && (
            <ul className="space-y-2.5">
              {versions.map((v) => (
                <li key={v.versionId} className="flex gap-3 text-body-small text-text-secondary">
                  <span className="w-20 shrink-0 text-badge text-text-muted">{describeChangeMoment(v.changedAt, now, settings.timeFormat)}</span>
                  {/* Un renglón por campo de la misma versión. */}
                  <span className="space-y-1">
                    {v.changes.map((c) => (
                      <span key={c.id} className="block">
                        {describeTaskChange(c, subjects, now, settings.timeFormat)}
                      </span>
                    ))}
                  </span>
                </li>
              ))}
            </ul>
          )}

          {PENDING.taskChanges && <p className="mt-2 text-badge text-status-info-text">{PENDING_NOTICE}</p>}
        </div>
      )}

      {confirming && (
        <ConfirmDialog
          title="¿Volver a tu versión?"
          message={describeRevertConfirm(changes)}
          confirmLabel="Volver a mi versión"
          onCancel={() => setConfirming(false)}
          onConfirm={confirmRevert}
        />
      )}
    </section>
  )
}
