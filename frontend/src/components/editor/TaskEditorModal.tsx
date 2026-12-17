import { useState } from 'react'
import type { ApiResult } from '../../api/client'
import { useSettingsContext } from '../../settings/SettingsContext'
import type { Subject, Task, TaskFormValues } from '../../types'
import { formatDateTime } from '../../utils/date'
import { PRIORITY_CONFIG } from '../../utils/priorityStyles'
import { getSubjectDotClass, SUBJECT_PILL_CLASS } from '../../utils/subjectPresets'
import { loadReminder, saveReminder } from '../../api/taskReminders'
import { reminderIssue, reminderIssueMessage, type ReminderPayload, type ReminderValue } from '../../utils/reminder'
import { PRIORITY_OPTIONS } from '../../utils/taskEditor'
import { descriptionExceedsLimit, isTitleTooLong, TITLE_COUNTER_FROM, TITLE_MAX_LENGTH, TITLE_TOO_LONG_MESSAGE, titleLength } from '../../utils/taskRules'
import { Badge } from '../Badge'
import { DescriptionCounter, DescriptionDialog } from '../DescriptionField'
import { MyChanges } from './MyChanges'
import { Icon } from '../Icon'
import { Modal } from '../Modal'
import { errorBoxClass, ghostButtonClass, iconButtonClass, PILL_TONE, primaryButtonClass, secondaryButtonClass } from '../ui'
import { DatePicker, ListPicker, ReminderPicker, SubjectPicker } from './Pickers'

// =============================================================================
// TaskEditorModal — ver y EDITAR una tarea en la misma ventana (pantallas 10, 11, 12, 26, 35)
// =============================================================================
// Reemplaza a la ventana de «detalle» (solo lectura) y al formulario de edición: ahora el
// título y la descripción se escriben en su sitio y cada dato de la columna derecha abre
// su selector (materia, fecha y hora, prioridad, estado, recordatorio). Nada se envía
// hasta «Guardar cambios»; «Cancelar» o Esc descartan.
//
// Reglas (contrato § 2.1): el título es obligatorio y tiene máximo 250 caracteres; sin
// fecha no hay hora; sin hora la tarea vence a las 23:59. «Completada» se aplica con el
// mismo endpoint de siempre (el padre decide: `onSave(values, completed)`).
//
// La descripción admite hasta 3 000 caracteres, pero solo se valida si la persona la CAMBIA (Q-05): una
// descripción larga importada de Moodle no bloquea editar otro campo.
// El RECORDATORIO por tarea se guarda en el servidor (`reminders`/`reminderAt` dentro de `PUT /tasks/:id`, CP-010).
// Un aviso personalizado no puede ser anterior a la creación de la tarea ni posterior a su fecha límite: se
// explica junto al campo y se desactiva «Guardar cambios».
// «Mis cambios» (componente MyChanges) lee el historial real de api/taskChanges.ts (hito 5, CP-008) y, tras
// «Volver a mi versión», este formulario toma los valores restaurados que devuelve la API.
// -----------------------------------------------------------------------------

interface Props {
  task: Task
  tasks: Task[] // para marcar con un punto los días que ya tienen tareas
  subjects: Subject[]
  today: string
  onClose: () => void
  // `values` puede traer los campos de recordatorio (`reminders`, `reminderAt`) cuando el backend ya los acepta.
  onSave: (values: TaskFormValues & Partial<ReminderPayload>, completed: boolean) => Promise<ApiResult<unknown>>
  onDelete: (id: string) => void
  onCreateSubject: (name: string) => Promise<Subject | null>
  // Tarea anterior / siguiente de la lista que se está viendo (null = no hay).
  onNavigate: (direction: -1 | 1) => void
  // Se llama tras «Volver a mi versión» para que la lista de tareas se vuelva a leer.
  onReverted: (task: Task | null) => void
  hasPrev: boolean
  hasNext: boolean
}

const STATUS_OPTIONS = [
  { id: 'pending', label: 'Pendiente' },
  { id: 'done', label: 'Completada' },
] as const

export function TaskEditorModal({ task, tasks, subjects, today, onClose, onSave, onDelete, onCreateSubject, onNavigate, onReverted, hasPrev, hasNext }: Props) {
  const { settings } = useSettingsContext()
  const [title, setTitle] = useState(task.title)
  const [description, setDescription] = useState(task.description)
  const [subjectId, setSubjectId] = useState<string | null>(task.subjectId)
  const [priority, setPriority] = useState(task.priority)
  const [dueDate, setDueDate] = useState<string | null>(task.dueDate)
  const [dueTime, setDueTime] = useState<string | null>(task.dueTime)
  const [completed, setCompleted] = useState(task.completed)
  // Recordatorio propio de la tarea (pantallas 35 y 60). Se lee de la propia tarea (`reminders`/`reminderAt`).
  const [reminder, setReminder] = useState<ReminderValue>(() => loadReminder(task))
  const reminderChanged = JSON.stringify(reminder) !== JSON.stringify(loadReminder(task))
  // El aviso debe caer entre la creación de la tarea y su fecha límite (pantalla 60 + regla del backend).
  const reminderError = reminderIssueMessage(reminderIssue(reminder, { createdAt: task.createdAt, dueDate, dueTime }))
  const [descriptionOpen, setDescriptionOpen] = useState(false)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const subject = subjects.find((s) => s.id === subjectId)
  const fromMoodle = task.source === 'moodle'
  const linked = fromMoodle && task.linkedToMoodle
  const busyDates = new Set(tasks.filter((t) => t.id !== task.id && t.dueDate).map((t) => t.dueDate as string))
  // Texto de la regla general de Configuración › Notificaciones («1 día antes · 20:00»).
  const firstOffset = settings.reminderOffsets[0]
  const generalReminder =
    firstOffset === undefined
      ? 'Sin recordatorio'
      : `${firstOffset >= 1440 ? `${firstOffset / 1440} ${firstOffset === 1440 ? 'día' : 'días'} antes` : `${firstOffset / 60} h antes`}${settings.reminderDelivery.mode === 'fixedTime' ? ` · ${settings.reminderDelivery.time}` : ''}`

  const length = titleLength(title)
  const tooLong = isTitleTooLong(title)
  // Una descripción larga de Moodle sin tocar NO bloquea editar otro campo (Q-05): solo cuenta si cambió.
  const descriptionTooLong = descriptionExceedsLimit(description, task.description)

  const dirty =
    title !== task.title || description !== task.description || subjectId !== task.subjectId || priority !== task.priority || dueDate !== task.dueDate || dueTime !== task.dueTime || completed !== task.completed || reminderChanged

  // Tras «Volver a mi versión» el backend devuelve la tarea restaurada: el formulario debe mostrar ESOS valores.
  // Si no, seguiría con el título/fecha viejos de Moodle y «Guardar cambios» los escribiría encima de lo restaurado.
  function handleReverted(restored: Task | null) {
    if (restored) {
      setTitle(restored.title)
      setDescription(restored.description)
      setSubjectId(restored.subjectId)
      setDueDate(restored.dueDate)
      setDueTime(restored.dueTime)
    }
    onReverted(restored)
  }

  async function save() {
    if (title.trim() === '') return setError('El título de la tarea es obligatorio.')
    if (tooLong) return setError(TITLE_TOO_LONG_MESSAGE)
    if (descriptionTooLong) return // el motivo ya se ve en el contador, junto al campo
    // El aviso no puede ser posterior a la fecha límite (pantalla 60): no se guarda. El motivo ya se ve
    // junto al campo Recordatorio; repetirlo en el cuadro de error de arriba sería ruido.
    if (reminderError) return
    setError('')
    setSaving(true)
    // `saveReminder` devuelve `reminders` y `reminderAt` para añadirlos al cuerpo del PUT (el servidor los guarda).
    const extra = saveReminder(task.id, reminder)
    const result = await onSave({ title: title.trim(), description, subjectId, priority, dueDate, dueTime: dueDate ? dueTime : null, ...extra }, completed)
    setSaving(false)
    if (!result.ok) setError(result.error.message)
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
        <div className="flex items-center">
          <button type="button" onClick={() => onNavigate(-1)} disabled={!hasPrev} className={iconButtonClass} aria-label="Tarea anterior" title="Tarea anterior">
            <Icon name="chevronUp" />
          </button>
          <button type="button" onClick={() => onNavigate(1)} disabled={!hasNext} className={iconButtonClass} aria-label="Tarea siguiente" title="Tarea siguiente">
            <Icon name="chevronDown" />
          </button>
          <button type="button" onClick={onClose} data-modal-close className={iconButtonClass} aria-label="Cerrar (Esc)" title="Cerrar (Esc)">
            <Icon name="close" />
          </button>
        </div>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault()
          void save()
        }}
      >
        <div className="grid md:grid-cols-[1fr_270px]">
          <div className="space-y-5 p-5">
            <div className="flex items-start gap-3">
              <button
                type="button"
                role="checkbox"
                aria-checked={completed}
                aria-label="Marcar como completada"
                onClick={() => setCompleted((c) => !c)}
                className={`mt-1 flex size-5 shrink-0 items-center justify-center rounded-full border-2 ${completed ? 'border-status-success bg-status-success text-text-on-accent' : PRIORITY_CONFIG[priority].checkClass}`}
              >
                {completed && <Icon name="check" className="size-3" />}
              </button>
              <div className="min-w-0 flex-1">
                <label htmlFor="editor-title" className="sr-only">Título</label>
                <input
                  id="editor-title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  aria-invalid={tooLong || title.trim() === ''}
                  placeholder="Título de la tarea"
                  className={`w-full rounded-sm bg-transparent px-1 py-0.5 text-modal-title text-text-primary placeholder:text-text-muted ${tooLong ? 'border border-status-danger-strong' : 'border border-transparent hover:border-border-field'}`}
                />
                {length >= TITLE_COUNTER_FROM && (
                  <p className={`mt-1 text-badge ${tooLong ? 'text-status-danger-text' : 'text-text-muted'}`}>{length}/{TITLE_MAX_LENGTH}</p>
                )}
                <div className="mt-2 flex items-start gap-1">
                  <label htmlFor="editor-description" className="sr-only">Descripción</label>
                  {/* Alto fijo de 4 líneas: un texto largo se desplaza dentro y la ventana no crece
                      (punto 2 de la v0.5). Para escribir en grande, «Ampliar». */}
                  <textarea
                    id="editor-description"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    rows={4}
                    aria-invalid={descriptionTooLong}
                    placeholder="Añade una descripción…"
                    className="w-full resize-none overflow-y-auto rounded-sm border border-transparent bg-transparent px-1 py-0.5 text-body text-text-secondary placeholder:text-text-muted hover:border-border-field"
                  />
                  <button
                    type="button"
                    onClick={() => setDescriptionOpen(true)}
                    aria-label="Ampliar descripción"
                    title="Ampliar"
                    className="mt-0.5 inline-flex size-8 shrink-0 items-center justify-center rounded-full text-text-secondary transition-colors hover:bg-bg-surface-hover hover:text-text-primary"
                  >
                    <Icon name="maximize" />
                  </button>
                </div>
                <DescriptionCounter value={description} saved={task.description} />
                {descriptionOpen && (
                  <DescriptionDialog
                    value={description}
                    saved={task.description}
                    taskTitle={title}
                    onCancel={() => setDescriptionOpen(false)}
                    onDone={(next) => {
                      setDescription(next)
                      setDescriptionOpen(false)
                    }}
                  />
                )}
              </div>
            </div>

            {linked && (
              <div className="flex items-start gap-3 rounded-md bg-status-warning-soft px-4 py-3 text-body-small text-text-primary">
                <Icon name="cap" className="mt-0.5 size-4 text-status-warning-text" />
                <p>Viene de Moodle, la fuente de verdad: título, descripción, fecha y materia se actualizan desde el campus. Si los cambias, tu versión queda en «Mis cambios». La prioridad y «completada» son tuyas.</p>
              </div>
            )}

            {fromMoodle && <MyChanges task={task} subjects={subjects} onReverted={handleReverted} />}

            {task.externalUrl && (
              <a href={task.externalUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 text-label-small text-text-secondary hover:text-accent-text">
                <Icon name="external" /> Abrir en Moodle
              </a>
            )}

            {error && (
              <p role="alert" className={errorBoxClass}>
                {error}
              </p>
            )}
          </div>

          <div className="bg-bg-column px-5 py-2 md:rounded-br-xl">
            <SubjectPicker subjects={subjects} value={subjectId} note={linked ? 'Lo actualiza Moodle' : undefined} onChange={setSubjectId} onCreate={onCreateSubject} />
            <DatePicker
              dueDate={dueDate}
              dueTime={dueTime}
              today={today}
              busyDates={busyDates}
              note={linked ? 'Lo actualiza Moodle' : undefined}
              onChange={(d, t) => {
                setDueDate(d)
                setDueTime(d ? t : null)
              }}
            />
            <ListPicker
              label="Prioridad"
              options={PRIORITY_OPTIONS}
              value={priority}
              onChange={setPriority}
              icon={<Icon name="flag" className={priority === 'high' ? 'text-priority-high-text' : priority === 'medium' ? 'text-status-warning-text' : 'text-status-info-text'} />}
              valueLabel={PRIORITY_CONFIG[priority].label}
            />
            <ListPicker
              label="Estado"
              options={STATUS_OPTIONS.map((o) => ({ id: o.id, label: o.label }))}
              value={completed ? 'done' : 'pending'}
              onChange={(id) => setCompleted(id === 'done')}
              icon={<Icon name={completed ? 'checkCircle' : 'clock'} />}
              valueLabel={completed ? 'Completada' : 'Pendiente'}
            />
            <ReminderPicker value={reminder} general={generalReminder} today={today} dueDate={dueDate} busyDates={busyDates} error={reminderError} onChange={setReminder} />
            <p className="py-3 text-badge text-text-muted">
              Creada el {formatDateTime(task.createdAt)} · Actualizada {formatDateTime(task.updatedAt)}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle px-5 py-3.5">
          <button type="button" onClick={() => onDelete(task.id)} className="flex items-center gap-2 text-label-small text-text-secondary hover:text-status-danger-text">
            <Icon name="trash" /> Eliminar tarea
          </button>
          <div className="flex items-center gap-3">
            <span className="hidden text-badge text-text-muted sm:inline">Esc para cerrar</span>
            <button type="button" onClick={onClose} className={dirty ? secondaryButtonClass : ghostButtonClass}>
              Cancelar
            </button>
            <button type="submit" disabled={saving || !dirty || reminderError !== '' || descriptionTooLong} aria-busy={saving} className={primaryButtonClass}>
              {saving ? 'Guardando…' : 'Guardar cambios'}
            </button>
          </div>
        </div>
      </form>
    </Modal>
  )
}
