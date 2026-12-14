import { useEffect, useMemo, useState } from 'react'
import * as tasksApi from '../../api/tasks'
import type { ReviewAction, ReviewItem } from '../../api/review'
import { useReview } from '../../hooks/useReview'
import type { MoodleConnection, Settings } from '../../settings/types'
import type { ArchivedTask, Subject, Task } from '../../types'
import { nowDate } from '../../utils/date'
import { describeResolution, type ReviewTab } from '../../utils/reviewView'
import { ArchivedTasks } from '../ArchivedTasks'
import { Icon } from '../Icon'
import { MoodleHelpDrawer } from '../settings/MoodleHelpDrawer'
import { MoodleSummary } from './MoodleSummary'
import { ReviewPanel } from './ReviewPanel'

// =============================================================================
// MoodlePage — Moodle: pestañas «Resumen» y «Revisión» (pantallas 07 y 22–24, 36–40)
// =============================================================================
// Reúne las dos pestañas y decide qué mostrar. El botón «Sincronizar ahora» está en la
// cabecera de App (useMoodleSync); aquí llega `syncVersion` para volver a pedir los
// avisos cada vez que se sincroniza, y `syncError`/`syncAnnouncement` para mostrarlos.
//
// ARCHIVO ANTIGUO (v0.2): hasta la v0.4 las tareas que dejaban de venir en el calendario
// iban a un archivo de 2 días. Ya no se crean, pero las que quedaron archivadas siguen
// ocultas de la lista y el backend todavía no las convierte en avisos (contrato § 5.2).
// Para que no queden inaccesibles se siguen mostrando, solo si existen, al final de
// «Ya no está en Moodle». Se retira cuando el backend las migre.
// -----------------------------------------------------------------------------

export type MoodleView = 'summary' | 'review'

interface MoodlePageProps {
  tasks: Task[]
  subjects: Subject[]
  connection: MoodleConnection | null
  connectionError: string
  settings: Settings
  view: MoodleView
  onChangeView: (view: MoodleView) => void
  syncVersion: number
  syncError: string
  syncAnnouncement: string
  // Recarga tareas y materias de App, y el estado de la conexión (contadores).
  onDataChanged: () => Promise<unknown>
  onOpenSettings: () => void
}

export function MoodlePage({
  tasks,
  subjects,
  connection,
  connectionError,
  settings,
  view,
  onChangeView,
  syncVersion,
  syncError,
  syncAnnouncement,
  onDataChanged,
  onOpenSettings,
}: MoodlePageProps) {
  const [reviewTab, setReviewTab] = useState<ReviewTab>('missing')
  const [helpOpen, setHelpOpen] = useState(false)
  const [announcement, setAnnouncement] = useState('')
  const [archived, setArchived] = useState<ArchivedTask[]>([])
  const [archiveError, setArchiveError] = useState('')
  const review = useReview({ tasks, onResolved: onDataChanged })
  const { reload } = review

  // «Ahora» se recalcula cuando cambian los avisos o se sincroniza: las fechas relativas
  // («hoy 15:58», «se borra mañana») no necesitan avanzar segundo a segundo.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const now = useMemo(() => nowDate(), [syncVersion, review.items])

  // Cada sincronización puede crear avisos: se vuelven a pedir (y el archivo antiguo, por si acaso).
  useEffect(() => {
    if (syncVersion === 0) return
    void reload()
    void loadArchived()
  }, [syncVersion, reload])

  async function loadArchived() {
    const result = await tasksApi.getArchivedTasks()
    if (result.ok) setArchived(result.value)
  }

  useEffect(() => {
    // Lectura inicial del archivo antiguo (efecto de datos: cambia el estado al llegar la respuesta).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadArchived()
  }, [])

  // Resolver un aviso: devuelve el texto de error ('' si salió bien) para que la tarjeta lo muestre.
  async function handleResolve(item: ReviewItem, action: ReviewAction): Promise<string> {
    const title = review.taskFor(item.taskId)?.title ?? 'la tarea'
    const result = await review.resolve(item, action)
    if (!result.ok) return result.error.message
    setAnnouncement(describeResolution(action.action, action.action === 'keepOne' ? (result.value.task?.title ?? title) : title))
    return ''
  }

  async function confirmArchived(id: string) {
    const result = await tasksApi.confirmTask(id)
    if (!result.ok) return setArchiveError(result.error.message)
    setArchiveError('')
    setArchived((prev) => prev.filter((t) => t.id !== id))
    await onDataChanged()
  }

  async function deleteArchived(id: string) {
    if (!window.confirm('¿Borrar esta tarea? No se volverá a importar de Moodle.')) return
    const result = await tasksApi.deleteTask(id)
    if (!result.ok) return setArchiveError(result.error.message)
    setArchiveError('')
    setArchived((prev) => prev.filter((t) => t.id !== id))
  }

  if (!connection) {
    return (
      <p role={connectionError ? 'alert' : 'status'} className="py-10 text-center text-body-small text-text-muted">
        {connectionError || 'Cargando el estado de la conexión...'}
      </p>
    )
  }

  const configured = connection.configured
  const reviewCount = connection.reviewCount

  const tabClass = (active: boolean) =>
    `flex min-h-11 items-center gap-1.5 rounded-full px-3 text-label-small transition-colors md:min-h-0 md:py-1.5 ${
      active ? 'bg-bg-surface text-text-primary shadow-sm' : 'text-text-secondary hover:text-text-primary'
    } disabled:cursor-not-allowed disabled:opacity-50`

  return (
    <div className="space-y-4">
      {/* Resultado de «Sincronizar ahora» para lectores de pantalla (el botón vive en la cabecera). */}
      <p role="status" className="sr-only">
        {syncAnnouncement || announcement}
      </p>

      <div role="group" aria-label="Vista de Moodle" className="inline-flex gap-0.5 rounded-full border border-border-subtle bg-bg-column p-0.75">
        <button type="button" aria-pressed={view === 'summary'} onClick={() => onChangeView('summary')} className={tabClass(view === 'summary')}>
          <Icon name="dashboard" className="size-3.5" />
          Resumen
        </button>
        <button type="button" aria-pressed={view === 'review'} disabled={!configured} onClick={() => onChangeView('review')} className={tabClass(view === 'review')}>
          <Icon name="checkCircle" className="size-3.5" />
          Revisión{reviewCount > 0 ? ` · ${reviewCount}` : ''}
        </button>
      </div>

      {syncError && (
        <p role="alert" className="rounded-md bg-status-danger-soft px-4 py-3 text-body-small text-status-danger-text">
          {syncError}
        </p>
      )}

      {view === 'summary' || !configured ? (
        <MoodleSummary
          connection={connection}
          now={now}
          timeFormat={settings.timeFormat}
          onOpenReview={(tab) => {
            setReviewTab(tab)
            onChangeView('review')
          }}
          onOpenSettings={onOpenSettings}
          onOpenHelp={() => setHelpOpen(true)}
        />
      ) : (
        <ReviewPanel
          items={review.items}
          loading={review.loading}
          error={review.error}
          settings={settings}
          subjects={subjects}
          now={now}
          busyId={review.busyId}
          taskFor={review.taskFor}
          onResolve={handleResolve}
          onOpenSyncSettings={onOpenSettings}
          onBackToSummary={() => onChangeView('summary')}
          tab={reviewTab}
          onChangeTab={setReviewTab}
          legacy={
            archived.length > 0 ? (
              <div className="mt-6 border-t border-border-subtle pt-4">
                {archiveError && (
                  <p role="alert" className="mb-2 text-body-small text-status-danger-text">
                    {archiveError}
                  </p>
                )}
                <ArchivedTasks tasks={archived} subjects={subjects} onConfirm={confirmArchived} onDelete={deleteArchived} />
              </div>
            ) : undefined
          }
        />
      )}

      {helpOpen && <MoodleHelpDrawer onClose={() => setHelpOpen(false)} />}
    </div>
  )
}
