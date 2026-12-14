import { useState } from 'react'
import type { ReactNode } from 'react'
import type { ReviewAction, ReviewItem } from '../../api/review'
import type { Subject, Task } from '../../types'
import { describeAutoDelete, describeDue, describeMoment, CHANGE_FIELD_LABEL, duplicateChoices, duplicateRoleLabel, formatChangeValue, includesCompletedRow, orderDuplicatePair } from '../../utils/reviewView'
import { formatDueDate, formatTimeOfDay, isToday } from '../../utils/date'
import { PRIORITY_CONFIG } from '../../utils/priorityStyles'
import { SUBJECT_PILL_CLASS, getSubjectDotClass } from '../../utils/subjectPresets'
import { Badge } from '../Badge'
import { Icon, type IconName } from '../Icon'
import { ConfirmDialog } from '../settings/ConfirmDialog'
import { ghostButtonClass, primaryButtonClass, secondaryButtonClass } from '../ui'

// =============================================================================
// ReviewCards — una tarjeta por tipo de aviso de Revisión (pantallas 22, 23, 24, 38, 39)
// =============================================================================
// Las tarjetas no llaman a la API: reciben `onResolve(acción)` y devuelven el texto de
// error ('' si salió bien). Así cada tarjeta puede mostrar el fallo DENTRO de sí misma,
// junto a los botones que acaba de pulsar la persona.
// Las acciones que BORRAN algo (Descartar, Quedarme con una) piden confirmación.
// -----------------------------------------------------------------------------

export interface CardProps {
  item: ReviewItem
  busy: boolean
  now: Date
  subjects: Subject[]
  timeFormat: '24h' | '12h'
  onResolve: (action: ReviewAction) => Promise<string>
}

type Tone = 'warning' | 'info' | 'accent'
const ICON_TONE: Record<Tone, string> = {
  warning: 'bg-status-warning-soft text-status-warning-text',
  info: 'bg-status-info-soft text-status-info-text',
  accent: 'bg-accent-soft text-accent-text',
}

// El marco común: icono redondo, contenido y acciones.
function CardShell({ icon, tone, children, actions, error }: { icon: IconName; tone: Tone; children: ReactNode; actions: ReactNode; error: string }) {
  return (
    <li className="rounded-md border border-border-subtle bg-bg-surface p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
        <span className={`flex size-8 shrink-0 items-center justify-center rounded-full ${ICON_TONE[tone]}`}>
          <Icon name={icon} />
        </span>
        <div className="min-w-0 flex-1">{children}</div>
        <div className="flex shrink-0 flex-wrap items-center gap-2 sm:justify-end">{actions}</div>
      </div>
      {error && (
        <p role="alert" className="mt-3 rounded-sm bg-status-danger-soft px-3 py-2 text-body-small text-status-danger-text">
          {error}
        </p>
      )}
    </li>
  )
}

// «Ética · venció el 18 dic · ya no está desde hoy 15:58»: punto de color de la materia + datos sueltos.
function MetaLine({ task, subjects, parts }: { task: Task | undefined; subjects: Subject[]; parts: string[] }) {
  const subject = task?.subjectId ? subjects.find((s) => s.id === task.subjectId) : undefined
  return (
    <p className="mt-1 flex flex-wrap items-center gap-x-1.5 text-badge text-text-secondary">
      <span className={`size-2 shrink-0 rounded-full ${subject ? getSubjectDotClass(subject.color) : 'border border-dashed border-text-muted'}`} aria-hidden="true" />
      <span>{subject ? subject.name : 'Sin materia'}</span>
      {parts.map((part) => (
        <span key={part}>· {part}</span>
      ))}
    </p>
  )
}

const TITLE_CLASS = 'text-card-title text-text-primary break-words'
const MISSING_TASK = 'Tarea no disponible'

// Hook mínimo: ejecuta una acción, guarda el error y lo limpia al reintentar.
function useAction(onResolve: CardProps['onResolve']) {
  const [error, setError] = useState('')
  async function run(action: ReviewAction) {
    setError('')
    setError(await onResolve(action))
  }
  return { error, run }
}

// ---------- Ya no está en Moodle (22, 38) ----------

export function MissingCard({ item, task, busy, now, subjects, onResolve }: CardProps & { task: Task | undefined }) {
  const { error, run } = useAction(onResolve)
  const [confirming, setConfirming] = useState(false)
  const title = task?.title ?? MISSING_TASK
  const parts = [describeDue(task?.dueDate ?? null, now), `ya no está desde ${describeMoment(item.createdAt, now)}`]
  if (item.autoDeleteAt) parts.push(describeAutoDelete(item.autoDeleteAt, now))

  return (
    <>
      <CardShell
        icon="archive"
        tone="warning"
        error={error}
        actions={
          <>
            <button type="button" disabled={busy} onClick={() => run({ action: 'keep' })} className={secondaryButtonClass} aria-label={`Conservar ${title}`}>
              <Icon name="check" />
              Conservar
            </button>
            <button type="button" disabled={busy} onClick={() => setConfirming(true)} className={ghostButtonClass} aria-label={`Descartar ${title}`}>
              <Icon name="trash" />
              Descartar
            </button>
          </>
        }
      >
        <h4 className={TITLE_CLASS}>{title}</h4>
        <MetaLine task={task} subjects={subjects} parts={parts} />
      </CardShell>
      {confirming && (
        <ConfirmDialog
          title={`¿Descartar «${title}»?`}
          message="La tarea se borra y no se vuelve a importar de Moodle. No se puede deshacer."
          confirmLabel="Descartar"
          onCancel={() => setConfirming(false)}
          onConfirm={async () => {
            const message = await onResolve({ action: 'discard' })
            if (!message) setConfirming(false)
            return message
          }}
        />
      )}
    </>
  )
}

// ---------- Volvió a Moodle (39) ----------

export function ReturnedCard({ item, task, busy, now, subjects, onResolve }: CardProps & { task: Task | undefined }) {
  const { error, run } = useAction(onResolve)
  const title = task?.title ?? MISSING_TASK
  const parts: string[] = []
  if (item.keptAt) parts.push(`la conservaste ${describeMoment(item.keptAt, now)}`)
  parts.push(`volvió a Moodle ${describeMoment(item.createdAt, now)}`)
  return (
    <CardShell
      icon="undo"
      tone="warning"
      error={error}
      actions={
        <>
          <button type="button" disabled={busy} onClick={() => run({ action: 'relink' })} className={primaryButtonClass} aria-label={`Vincular ${title} con Moodle`}>
            Vincular con Moodle
          </button>
          <button type="button" disabled={busy} onClick={() => run({ action: 'keepSeparate' })} className={secondaryButtonClass} aria-label={`Mantener ${title} separada`}>
            Mantener separada
          </button>
        </>
      }
    >
      <h4 className={TITLE_CLASS}>{title}</h4>
      <MetaLine task={task} subjects={subjects} parts={parts} />
    </CardShell>
  )
}

// ---------- Cambió en Moodle (24) ----------

export function ChangedCard({ item, task, busy, now, subjects, timeFormat, onResolve }: CardProps & { task: Task | undefined }) {
  const { error, run } = useAction(onResolve)
  const title = task?.title ?? MISSING_TASK
  const parts = [`cambió ${describeMoment(item.createdAt, now)}`]
  const rows = (item.changes ?? []).map((change) => ({
    key: change.field,
    label: CHANGE_FIELD_LABEL[change.field],
    before: formatChangeValue(change, change.before, subjects, now, timeFormat),
    after: formatChangeValue(change, change.after, subjects, now, timeFormat),
  }))

  return (
    <CardShell
      icon="refresh"
      tone="info"
      error={error}
      actions={
        <>
          <button type="button" disabled={busy} onClick={() => run({ action: 'keepMine' })} className={secondaryButtonClass} aria-label={`Volver a mi versión de ${title}`}>
            Volver a mi versión
          </button>
          <button type="button" disabled={busy} onClick={() => run({ action: 'acceptMoodle' })} className={primaryButtonClass} aria-label={`Aceptar lo de Moodle en ${title}`}>
            Aceptar lo de Moodle
          </button>
        </>
      }
    >
      <h4 className={TITLE_CLASS}>{title}</h4>
      <MetaLine task={task} subjects={subjects} parts={parts} />
      <dl className="mt-2 space-y-1 rounded-sm bg-bg-surface-hover px-3 py-2">
        {rows.map((row) => (
          <div key={row.key} className="flex flex-wrap items-center gap-x-3 text-body-small">
            <dt className="w-24 shrink-0 text-text-secondary">{row.label}</dt>
            <dd className="flex min-w-0 flex-wrap items-center gap-x-2">
              <span className="text-text-secondary">{row.before}</span>
              <span className="sr-only">cambia a</span>
              <Icon name="chevronRight" className="size-3.5" />
              <span className="text-label-small text-text-primary">{row.after}</span>
            </dd>
          </div>
        ))}
        {/* Moodle nunca cambia «completada»: si lo está, se recuerda que SIGUE completada. */}
        {includesCompletedRow(task) && (
          <div className="flex flex-wrap items-center gap-x-3 text-body-small">
            <dt className="w-24 shrink-0 text-text-secondary">Estado</dt>
            <dd className="flex items-center gap-x-2">
              <span className="text-text-secondary">Completada</span>
              <span className="sr-only">se mantiene</span>
              <Icon name="chevronRight" className="size-3.5" />
              <span className="text-label-small text-text-primary">Sigue completada</span>
            </dd>
          </div>
        )}
      </dl>
    </CardShell>
  )
}

// ---------- Posible duplicado (23) ----------

function TaskMini({ task, subjects, timeFormat }: { task: Task; subjects: Subject[]; timeFormat: '24h' | '12h' }) {
  const subject = task.subjectId ? subjects.find((s) => s.id === task.subjectId) : undefined
  const priority = PRIORITY_CONFIG[task.priority]
  const due = task.dueDate ? `${formatDueDate(task.dueDate)}${task.dueTime ? ` · ${formatTimeOfDay(task.dueTime, timeFormat)}` : ''}` : 'Sin fecha'
  return (
    <div className="flex min-w-0 gap-3 rounded-md border border-border-subtle bg-bg-surface p-3">
      <span className={`mt-0.5 size-5 shrink-0 rounded-full border-2 ${priority.checkClass}`} aria-hidden="true" />
      <div className="min-w-0">
        <p className={TITLE_CLASS}>{task.title}</p>
        {task.description && <p className="mt-0.5 line-clamp-2 text-body-small text-text-secondary">{task.description}</p>}
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <Badge tone={isToday(task.dueDate) && !task.completed ? 'success' : 'neutral'}>
            <Icon name="calendar" className="size-3" />
            {due}
          </Badge>
          <Badge className={priority.badgeClass}>
            <Icon name="flag" className="size-3" />
            {priority.label}
          </Badge>
          {subject && (
            <Badge className={`gap-1.5 ${SUBJECT_PILL_CLASS}`}>
              <span className={`size-2 rounded-full ${getSubjectDotClass(subject.color)}`} />
              {subject.name}
            </Badge>
          )}
          {task.source === 'moodle' && (
            <Badge tone="warning">
              <Icon name="cap" className="size-3" />
              Moodle
            </Badge>
          )}
        </div>
      </div>
    </div>
  )
}

export function DuplicateCard({ item, taskA, taskB, busy, subjects, timeFormat, onResolve }: CardProps & { taskA: Task | undefined; taskB: Task | undefined }) {
  const { error, run } = useAction(onResolve)
  // Para «Quedarme con…»: qué tarea se borraría (la otra) y si hay que avisar que era de Moodle.
  const [pending, setPending] = useState<{ keep: Task; drop: Task } | null>(null)

  if (!taskA || !taskB) {
    return (
      <CardShell
        icon="copy"
        tone="accent"
        error={error}
        actions={
          <button type="button" disabled={busy} onClick={() => run({ action: 'keepBoth' })} className={secondaryButtonClass}>
            Mantener ambas
          </button>
        }
      >
        <h4 className={TITLE_CLASS}>Posible duplicado</h4>
        <p className="mt-1 text-body-small text-text-secondary">No se pudieron cargar las dos tareas. Puedes mantener ambas y revisarlas después.</p>
      </CardShell>
    )
  }

  const [first, second] = orderDuplicatePair(taskA, taskB)
  const choices = duplicateChoices(first, second)

  return (
    <li className="rounded-md border border-border-subtle bg-bg-surface p-4">
      <div className="flex flex-col gap-3 md:flex-row md:items-start">
        <div className="min-w-0 flex-1">
          <p className="mb-1.5 text-overline uppercase text-text-muted">{duplicateRoleLabel(first)}</p>
          <TaskMini task={first} subjects={subjects} timeFormat={timeFormat} />
        </div>
        <div className="shrink-0 text-center md:self-center md:px-3">
          <p className="text-page-title text-accent-text">{item.similarity ?? '?'} %</p>
          <p className="text-badge text-text-muted">parecidas</p>
        </div>
        <div className="min-w-0 flex-1">
          <p className="mb-1.5 text-overline uppercase text-text-muted">{duplicateRoleLabel(second)}</p>
          <TaskMini task={second} subjects={subjects} timeFormat={timeFormat} />
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
        <button type="button" disabled={busy} onClick={() => run({ action: 'keepBoth' })} className={ghostButtonClass}>
          Mantener ambas
        </button>
        {choices.map((choice) => (
          <button
            key={choice.keepTaskId}
            type="button"
            disabled={busy}
            onClick={() => setPending({ keep: choice.keepTaskId === first.id ? first : second, drop: choice.keepTaskId === first.id ? second : first })}
            className={choice.primary ? primaryButtonClass : secondaryButtonClass}
          >
            {choice.label}
          </button>
        ))}
      </div>
      {error && (
        <p role="alert" className="mt-3 rounded-sm bg-status-danger-soft px-3 py-2 text-body-small text-status-danger-text">
          {error}
        </p>
      )}
      {pending && (
        <ConfirmDialog
          title={`¿Quedarte con «${pending.keep.title}»?`}
          message={`Se borra «${pending.drop.title}».${pending.drop.source === 'moodle' ? ' Como viene de Moodle, no se volverá a importar.' : ''} No se puede deshacer.`}
          confirmLabel="Quedarme con esta"
          onCancel={() => setPending(null)}
          onConfirm={async () => {
            const message = await onResolve({ action: 'keepOne', keepTaskId: pending.keep.id })
            if (!message) setPending(null)
            return message
          }}
        />
      )}
    </li>
  )
}
