import { useState } from 'react'
import type { ReactNode } from 'react'
import { DEMO_MY_CHANGES } from '../demo/myChanges'
import type { Subject, Task } from '../types'
import { useSettingsContext } from '../settings/SettingsContext'
import { formatDateTime, formatFullDate, formatTimeOfDay, isOverdue, isToday } from '../utils/date'
import { PRIORITY_CONFIG } from '../utils/priorityStyles'
import { getSubjectDotClass, SUBJECT_PILL_CLASS } from '../utils/subjectPresets'
import { Badge } from './Badge'
import { Icon } from './Icon'
import { Modal } from './Modal'
import { PILL_TONE, ghostButtonClass, iconButtonClass, primaryButtonClass } from './ui'

// =============================================================================
// TaskDetailModal — detalle de una tarea (pantalla 26 de Figma)
// =============================================================================
// Dos columnas: a la izquierda título, descripción y, si viene de Moodle, el aviso de
// «Moodle es la fuente de verdad» y el historial «Mis cambios»; a la derecha los datos
// (materia, fecha, prioridad, estado) y las fechas de creación y actualización.
//
// «Mis cambios» usa DATOS DE EJEMPLO (demo/myChanges.ts): el endpoint llega con el hito 5.
// Editar sigue haciéndose con el formulario («Editar»); la edición en línea de Figma
// (pantallas 10–12 y 35) queda pendiente.
//
// PROPS: task, subjects (nombre y color de la materia), onClose, onEdit y onDelete (App
// decide; aquí solo AVISAMOS).
// -----------------------------------------------------------------------------

interface TaskDetailModalProps {
  task: Task
  subjects: Subject[]
  onClose: () => void
  onEdit: (task: Task) => void
  onDelete?: (id: string) => void
}

// Una fila de la columna derecha: etiqueta (y nota opcional a la derecha) + valor.
function Field({ label, note, children }: { label: string; note?: string; children: ReactNode }) {
  return (
    <div className="border-b border-border-subtle py-3.5 last:border-b-0">
      <div className="flex items-center justify-between gap-2">
        <dt className="text-label-small text-text-secondary">{label}</dt>
        {note && (
          <span className="flex items-center gap-1 text-badge text-text-muted">
            <Icon name="cap" className="size-3" /> {note}
          </span>
        )}
      </div>
      <dd className="mt-1.5 text-body text-text-primary">{children}</dd>
    </div>
  )
}

export function TaskDetailModal({ task, subjects, onClose, onEdit, onDelete }: TaskDetailModalProps) {
  const subject = task.subjectId === null ? undefined : subjects.find((s) => s.id === task.subjectId)
  const priority = PRIORITY_CONFIG[task.priority]
  const { settings } = useSettingsContext()
  const overdue = isOverdue(task.dueDate, task.completed, task.dueTime)
  const fromMoodle = task.source === 'moodle'
  const [changesOpen, setChangesOpen] = useState(true)

  // Estado en una sola palabra, con el mismo criterio que usa el tablero.
  let status = 'Pendiente'
  let statusIcon: 'clock' | 'checkCircle' | 'alertCircle' = 'clock'
  if (task.completed) {
    status = 'Completada'
    statusIcon = 'checkCircle'
  } else if (overdue) {
    status = 'Vencida'
    statusIcon = 'alertCircle'
  } else if (isToday(task.dueDate)) {
    status = 'Vence hoy'
  }

  return (
    <Modal title={task.title} onClose={onClose} bare>
      <div className="flex items-center justify-between gap-3 border-b border-border-subtle px-5 py-3">
        <div className="flex min-w-0 flex-wrap items-center gap-2 text-body-small text-text-secondary">
          {subject ? (
            <Badge className={`min-w-0 ${SUBJECT_PILL_CLASS}`}>
              <span className={`size-2 shrink-0 rounded-full ${getSubjectDotClass(subject.color)}`} />
              <span className="truncate">{subject.name}</span>
            </Badge>
          ) : (
            <Badge tone="neutral">Sin materia</Badge>
          )}
          {fromMoodle && (
            <>
              <Icon name="chevronRight" className="size-3" />
              <Badge className={PILL_TONE.warning}>
                <Icon name="cap" className="size-3" /> {task.linkedToMoodle ? 'Importada de Moodle' : 'Antes importada de Moodle'}
              </Badge>
            </>
          )}
        </div>
        <button type="button" onClick={onClose} data-modal-close className={iconButtonClass} aria-label="Cerrar (Esc)" title="Cerrar (Esc)">
          <Icon name="close" />
        </button>
      </div>

      <div className="grid md:grid-cols-[1fr_270px]">
        <div className="space-y-5 p-5">
          <div className="flex items-start gap-3">
            <span className={`mt-1 flex size-5 shrink-0 items-center justify-center rounded-full border-2 ${task.completed ? 'border-status-success bg-status-success text-text-on-accent' : 'border-accent-default'}`}>
              {task.completed && <Icon name="check" className="size-3" />}
            </span>
            <div className="min-w-0">
              <h3 id="modal-title" className="text-modal-title text-text-primary break-words">{task.title}</h3>
              {task.description ? (
                // pre-wrap respeta los saltos de línea; overflow-wrap:anywhere parte las URLs largas.
                <p className="mt-2 whitespace-pre-wrap text-body text-text-secondary [overflow-wrap:anywhere]">{task.description}</p>
              ) : (
                <p className="mt-2 text-body text-text-muted">Sin descripción.</p>
              )}
            </div>
          </div>

          {fromMoodle && task.linkedToMoodle && (
            <div className="flex items-start gap-3 rounded-md bg-status-warning-soft px-4 py-3 text-body-small text-text-primary">
              <Icon name="cap" className="mt-0.5 size-4 text-status-warning-text" />
              <p>Viene de Moodle, la fuente de verdad: título, descripción, fecha y materia se actualizan desde el campus. Si los cambias, tu versión queda en «Mis cambios». La prioridad y «completada» son tuyas.</p>
            </div>
          )}

          {fromMoodle && (
            <section aria-label="Mis cambios" className="rounded-md border border-border-subtle">
              <div className="flex items-center justify-between gap-3 px-4 py-3">
                <button type="button" aria-expanded={changesOpen} onClick={() => setChangesOpen((o) => !o)} className="flex items-center gap-2 text-label-strong text-text-primary">
                  <Icon name={changesOpen ? 'chevronUp' : 'chevronDown'} className="size-4" />
                  Mis cambios
                  <span className="rounded-full bg-bg-surface-hover px-1.5 text-count text-text-secondary">{DEMO_MY_CHANGES.length}</span>
                </button>
                <button type="button" disabled title="Próximamente (hito 5)" className="flex items-center gap-1.5 text-label-small text-text-secondary disabled:opacity-60">
                  <Icon name="refresh" /> Volver a mi versión
                </button>
              </div>
              {changesOpen && (
                <ul className="space-y-2.5 px-4 pb-3.5">
                  {DEMO_MY_CHANGES.map((c) => (
                    <li key={c.id} className="flex gap-3 text-body-small text-text-secondary">
                      <span className="w-20 shrink-0 text-badge text-text-muted">{c.when}</span>
                      <span>{c.text}</span>
                    </li>
                  ))}
                  <li className="text-badge text-status-info-text">Datos de ejemplo: el historial real llega con el hito 5.</li>
                </ul>
              )}
            </section>
          )}

          {task.externalUrl && (
            <a href={task.externalUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 text-label-small text-text-secondary hover:text-accent-text">
              <Icon name="external" /> Abrir en Moodle
            </a>
          )}
        </div>

        <dl className="bg-bg-column px-5 py-2 md:rounded-br-xl">
          <Field label="Materia" note={task.linkedToMoodle ? 'Lo actualiza Moodle' : undefined}>
            {subject ? (
              <span className="flex items-center gap-2">
                <span className={`size-2.5 rounded-full ${getSubjectDotClass(subject.color)}`} /> {subject.name}
              </span>
            ) : (
              <span className="text-text-muted">Sin materia</span>
            )}
          </Field>
          <Field label="Fecha" note={task.linkedToMoodle ? 'Lo actualiza Moodle' : undefined}>
            {task.dueDate ? (
              <span className="first-letter:uppercase">
                {formatFullDate(task.dueDate)}
                {/* Sin hora, la tarea vence a las 23:59 (contrato § 2.1). */}
                {' · '}
                {task.dueTime ? formatTimeOfDay(task.dueTime, settings.timeFormat) : 'Fin del día (23:59)'}
              </span>
            ) : (
              <span className="text-text-muted">Sin fecha límite</span>
            )}
          </Field>
          <Field label="Prioridad">
            <span className="flex items-center gap-2">
              <span className={`size-2 rounded-full ${priority.dotClass}`} /> {priority.label}
            </span>
          </Field>
          <Field label="Estado">
            <span className="flex items-center gap-2">
              <Icon name={statusIcon} /> {status}
            </span>
          </Field>
          <p className="py-3.5 text-badge text-text-muted">
            Creada el {formatDateTime(task.createdAt)} · Actualizada {formatDateTime(task.updatedAt)}
          </p>
        </dl>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle px-5 py-3.5">
        {onDelete ? (
          <button type="button" onClick={() => onDelete(task.id)} className="flex items-center gap-2 text-label-small text-text-secondary hover:text-status-danger-text">
            <Icon name="trash" /> Eliminar tarea
          </button>
        ) : (
          <span />
        )}
        <div className="flex items-center gap-3">
          <span className="hidden text-badge text-text-muted sm:inline">Esc para cerrar</span>
          <button type="button" onClick={onClose} className={ghostButtonClass}>
            Cerrar
          </button>
          <button type="button" onClick={() => onEdit(task)} className={primaryButtonClass}>
            Editar
          </button>
        </div>
      </div>
    </Modal>
  )
}
