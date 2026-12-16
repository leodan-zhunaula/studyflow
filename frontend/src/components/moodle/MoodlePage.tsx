import { useEffect, useMemo, useState } from 'react'
import * as subjectsApi from '../../api/subjects'
import type { ReviewAction, ReviewItem } from '../../api/review'
import { useReview } from '../../hooks/useReview'
import type { MoodleConnection, Settings } from '../../settings/types'
import type { Subject, Task } from '../../types'
import { nowDate } from '../../utils/date'
import { describeResolution, type ReviewTab } from '../../utils/reviewView'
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
// El archivo de 2 días (v0.2) ya no existe en la interfaz: el backend migró las tareas archivadas a
// avisos «Ya no está en Moodle» (CP-006, migración 007) y sus rutas están obsoletas.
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
  // Subpestaña de Revisión. Vive en App para que otras pantallas puedan abrir una concreta
  // (el aviso de Inicio lleva directo a «Materias»).
  reviewTab: ReviewTab
  onChangeReviewTab: (tab: ReviewTab) => void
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
  reviewTab,
  onChangeReviewTab,
  syncVersion,
  syncError,
  syncAnnouncement,
  onDataChanged,
  onOpenSettings,
}: MoodlePageProps) {
  const [helpOpen, setHelpOpen] = useState(false)
  // Aviso de la última acción en Revisión, con la sincronización en la que se dijo: si luego se sincroniza
  // otra vez, manda el aviso de la sincronización (el más reciente) y no se repite uno viejo.
  const [resolved, setResolved] = useState({ text: '', version: 0 })
  const review = useReview({ tasks, onResolved: onDataChanged })
  const { reload } = review

  // «Ahora» se recalcula cuando cambian los avisos o se sincroniza: las fechas relativas
  // («hoy 15:58», «se borra mañana») no necesitan avanzar segundo a segundo.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const now = useMemo(() => nowDate(), [syncVersion, review.items])

  // Cada sincronización puede crear avisos: se vuelven a pedir.
  useEffect(() => {
    if (syncVersion === 0) return
    void reload()
  }, [syncVersion, reload])

  // Resolver un aviso: devuelve el texto de error ('' si salió bien) para que la tarjeta lo muestre.
  async function handleResolve(item: ReviewItem, action: ReviewAction): Promise<string> {
    // En los avisos de materia el «título» es el nombre de la materia (no hay tarea).
    const title = item.type === 'subject' ? (subjects.find((s) => s.id === item.subjectId)?.name ?? 'la materia') : (review.taskFor(item.taskId)?.title ?? 'la tarea')
    const result = await review.resolve(item, action)
    if (!result.ok) return result.error.message
    const kind = item.type === 'subject' && action.action === 'keepSeparate' ? 'keepSeparateSubject' : action.action
    setResolved({ text: describeResolution(kind, action.action === 'keepOne' ? (result.value.task?.title ?? title) : title), version: syncVersion })
    return ''
  }

  // Color de una materia nueva de Moodle (pantalla 25): `PUT /subjects/:id`. Devuelve el error o ''.
  async function handleSetSubjectColor(subjectId: string, color: string): Promise<string> {
    const result = await subjectsApi.updateSubject(subjectId, { color })
    return result.ok ? '' : result.error.message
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
        {resolved.version === syncVersion && resolved.text ? resolved.text : syncAnnouncement}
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
            onChangeReviewTab(tab)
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
          onChangeTab={onChangeReviewTab}
          onSetSubjectColor={handleSetSubjectColor}
        />
      )}

      {helpOpen && <MoodleHelpDrawer onClose={() => setHelpOpen(false)} />}
    </div>
  )
}
