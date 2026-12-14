import { useId, useRef, useState } from 'react'
import type { KeyboardEvent, ReactNode } from 'react'
import type { ReviewAction, ReviewItem } from '../../api/review'
import type { Settings } from '../../settings/types'
import type { Subject, Task } from '../../types'
import { REVIEW_TABS, countReviewItems, describeDeadline, groupReviewItems, isAutoDeleteSoon, type ReviewTab } from '../../utils/reviewView'
import { Icon } from '../Icon'
import { secondaryButtonClass } from '../ui'
import { DEMO_SUBJECT_NOTICES } from '../../demo/subjectsReview'
import { ChangedCard, DuplicateCard, MissingCard, ReturnedCard } from './ReviewCards'
import { ReviewSubjects } from './ReviewSubjects'

// =============================================================================
// ReviewPanel — Moodle › Revisión (pantallas 22, 23, 24, 38, 39 y 40)
// =============================================================================
// Cuatro subpestañas con su contador. Es un patrón de PESTAÑAS (WAI-ARIA tabs): el
// teclado usa las flechas ← → entre pestañas, y Tab entra al contenido.
// -----------------------------------------------------------------------------

interface ReviewPanelProps {
  items: ReviewItem[]
  loading: boolean
  error: string
  settings: Settings
  subjects: Subject[]
  now: Date
  busyId: string | null
  taskFor: (id: string | null) => Task | undefined
  onResolve: (item: ReviewItem, action: ReviewAction) => Promise<string>
  onOpenSyncSettings: () => void
  onBackToSummary: () => void
  tab: ReviewTab
  onChangeTab: (tab: ReviewTab) => void
  // Contenido extra al final de «Ya no está» (las tareas archivadas con el sistema anterior).
  legacy?: ReactNode
}

function InfoBanner({ title, children, action }: { title?: string; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-center gap-3 rounded-md bg-bg-surface-hover px-4 py-3 text-body-small text-text-secondary">
      <span className="text-text-secondary">
        <Icon name="info" />
      </span>
      <div className="min-w-0 flex-1">
        {title && <p className="text-label text-text-primary">{title}</p>}
        <p>{children}</p>
      </div>
      {action}
    </div>
  )
}

export function ReviewPanel({ items, loading, error, settings, subjects, now, busyId, taskFor, onResolve, onOpenSyncSettings, onBackToSummary, tab, onChangeTab, legacy }: ReviewPanelProps) {
  const baseId = useId()
  const refs = useRef<Record<string, HTMLButtonElement | null>>({})
  const groups = groupReviewItems(items)
  // «Materias» (pantalla 25) usa avisos de EJEMPLO: no cuentan en el total real ni en el menú lateral.
  const [subjectNotices, setSubjectNotices] = useState(DEMO_SUBJECT_NOTICES)
  const [subjectMessage, setSubjectMessage] = useState('')
  const counts = { ...countReviewItems(items), subject: subjectNotices.length }
  const total = items.length
  const timeFormat = settings.timeFormat

  function moveTab(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const keys: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1 }
    if (!(event.key in keys)) return
    event.preventDefault()
    const next = REVIEW_TABS[(index + keys[event.key] + REVIEW_TABS.length) % REVIEW_TABS.length]
    onChangeTab(next.id)
    refs.current[next.id]?.focus()
  }

  const cardProps = (item: ReviewItem) => ({
    item,
    busy: busyId === item.id,
    now,
    subjects,
    timeFormat,
    onResolve: (action: ReviewAction) => onResolve(item, action),
  })

  // Los que se borran en menos de 24 h (pantalla 38): aviso naranja encima de la lista.
  const soon = groups.missing.filter((i) => i.type === 'missing' && isAutoDeleteSoon(i.autoDeleteAt, now))

  let body: ReactNode
  if (loading) {
    body = (
      <p role="status" className="py-10 text-center text-body-small text-text-muted">
        Cargando los avisos...
      </p>
    )
  } else if (error) {
    body = (
      <p role="alert" className="rounded-sm bg-status-danger-soft px-3 py-2 text-body-small text-status-danger-text">
        No se pudieron cargar los avisos: {error}
      </p>
    )
  } else if (total === 0 && !legacy && tab !== 'subject') {
    // Pantalla 40: nada pendiente en ninguna pestaña.
    body = (
      <div className="flex flex-col items-center py-12 text-center">
        <span className="flex size-12 items-center justify-center rounded-full bg-status-success-soft text-status-success-text">
          <Icon name="checkCircle" className="size-6" />
        </span>
        <h4 className="mt-3 text-modal-title text-text-primary">Todo revisado</h4>
        <p className="mt-1 max-w-sm text-body-small text-text-secondary">No hay nada pendiente de Moodle. Si algo cambia en el campus, aparecerá aquí en la próxima sincronización.</p>
        <button type="button" onClick={onBackToSummary} className={`mt-4 ${secondaryButtonClass}`}>
          Volver al Resumen
        </button>
      </div>
    )
  } else if (tab === 'missing') {
    const keep = settings.missingTaskMode === 'keep'
    body = (
      <>
        <InfoBanner
          title={keep ? 'Modo: mantener hasta que yo revise' : `Modo: se borran solas a los ${settings.autoDeleteDays ?? '?'} días`}
          action={
            <button type="button" onClick={onOpenSyncSettings} className={secondaryButtonClass}>
              Cambiar
            </button>
          }
        >
          {keep
            ? 'Estas tareas ya no aparecen en tu calendario de Moodle: se borraron o se ocultaron. Revisa en el campus antes de decidir.'
            : `Estas tareas ya no aparecen en Moodle. Elegiste borrarlas solas tras ${settings.autoDeleteDays ?? '?'} días: si alguna sigue vigente, consérvala antes.`}
        </InfoBanner>
        {soon.length > 0 && (
          <div role="status" className="mb-4 flex items-start gap-3 rounded-md bg-status-warning-soft px-4 py-3 text-body-small text-text-primary">
            <span className="text-status-warning-text">
              <Icon name="warning" />
            </span>
            <div>
              <p className="text-label">{soon.length === 1 ? '1 tarea se borra en menos de 24 horas' : `${soon.length} tareas se borran en menos de 24 horas`}</p>
              <p>
                {soon.length === 1
                  ? `«${taskFor(soon[0].taskId)?.title ?? 'Una tarea'}» se borrará el ${describeDeadline(soon[0].autoDeleteAt as string, timeFormat)} si no la conservas.`
                  : 'Revísalas hoy: si no las conservas, se borrarán solas.'}
              </p>
            </div>
          </div>
        )}
        {groups.missing.length === 0 ? (
          <p className="py-6 text-center text-body-small text-text-muted">Nada pendiente aquí.</p>
        ) : (
          <ul className="space-y-3">
            {groups.missing.map((item) =>
              item.type === 'returned' ? (
                <ReturnedCard key={item.id} {...cardProps(item)} task={taskFor(item.taskId)} />
              ) : (
                <MissingCard key={item.id} {...cardProps(item)} task={taskFor(item.taskId)} />
              ),
            )}
          </ul>
        )}
        <p className="mt-4 max-w-3xl text-badge text-text-muted">
          {keep
            ? 'Conservar la convierte en una tarea normal sin vínculo con Moodle (si reaparece, llega aquí como «Volvió a Moodle»). Descartar la borra y no se vuelve a importar.'
            : 'Conservar la convierte en una tarea normal sin vínculo con Moodle. Descartar la borra ya. Si no haces nada, se borra al cumplir el plazo (mínimo 3 días; cámbialo en Configuración › Sincronización).'}
        </p>
        {legacy}
      </>
    )
  } else if (tab === 'duplicate') {
    body = (
      <>
        <InfoBanner>StudyFlow ya descartó solas las copias exactas. Estas se parecen mucho (título y descripción) pero no son idénticas: decide tú.</InfoBanner>
        {groups.duplicate.length === 0 ? (
          <p className="py-6 text-center text-body-small text-text-muted">Nada pendiente aquí.</p>
        ) : (
          <ul className="space-y-3">
            {groups.duplicate.map((item) => (
              <DuplicateCard key={item.id} {...cardProps(item)} taskA={taskFor(item.taskId)} taskB={taskFor(item.otherTaskId)} />
            ))}
          </ul>
        )}
      </>
    )
  } else if (tab === 'changed') {
    body = (
      <>
        <InfoBanner>Moodle cambió estas tareas después de que las editaras o completaras, y no las pisó. Elige qué versión conservar.</InfoBanner>
        {groups.changed.length === 0 ? (
          <p className="py-6 text-center text-body-small text-text-muted">Nada pendiente aquí.</p>
        ) : (
          <ul className="space-y-3">
            {groups.changed.map((item) => (
              <ChangedCard key={item.id} {...cardProps(item)} task={taskFor(item.taskId)} />
            ))}
          </ul>
        )}
      </>
    )
  } else {
    body = (
      <>
        <ReviewSubjects
          notices={subjectNotices}
          onResolved={(id, message) => {
            setSubjectNotices((list) => list.filter((n) => n.id !== id))
            setSubjectMessage(message)
          }}
        />
        <p role="status" className="sr-only">{subjectMessage}</p>
      </>
    )
  }

  return (
    <section aria-label="Revisión de Moodle" className="rounded-lg border border-border-subtle bg-bg-surface p-6 shadow-sm">
      <div role="tablist" aria-label="Qué revisar" className="mb-4 flex flex-wrap gap-x-1 border-b border-border-subtle">
        {REVIEW_TABS.map((t, index) => {
          const active = tab === t.id
          const count = counts[t.id]
          return (
            <button
              key={t.id}
              ref={(el) => {
                refs.current[t.id] = el
              }}
              id={`${baseId}-tab-${t.id}`}
              type="button"
              role="tab"
              aria-selected={active}
              aria-controls={`${baseId}-panel`}
              tabIndex={active ? 0 : -1}
              onClick={() => onChangeTab(t.id)}
              onKeyDown={(event) => moveTab(event, index)}
              className={`-mb-px flex min-h-11 items-center gap-2 border-b-2 px-3 text-label transition-colors md:min-h-10 ${
                active ? 'border-accent-default text-accent-text' : 'border-transparent text-text-secondary hover:text-text-primary'
              }`}
            >
              {t.label}
              <span className={`rounded-full px-1.5 text-count ${count > 0 && active ? 'bg-accent-soft text-accent-text' : 'bg-bg-surface-hover text-text-secondary'}`}>{count}</span>
            </button>
          )
        })}
      </div>
      <div id={`${baseId}-panel`} role="tabpanel" aria-labelledby={`${baseId}-tab-${tab}`}>
        {body}
      </div>
    </section>
  )
}
