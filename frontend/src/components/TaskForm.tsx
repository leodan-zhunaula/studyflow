import { useState } from 'react'
import type { SubmitEvent } from 'react'
import type { ApiResult } from '../api/client'
import type { Priority, Subject, TaskFormValues } from '../types'
import { addDays, getTodayString } from '../utils/date'
import { PRIORITY_CONFIG } from '../utils/priorityStyles'
import { DESCRIPTION_TOO_LONG_MESSAGE, descriptionExceedsLimit, isTitleTooLong, TITLE_COUNTER_FROM, TITLE_MAX_LENGTH, TITLE_TOO_LONG_MESSAGE, titleLength } from '../utils/taskRules'
import { DescriptionField } from './DescriptionField'
import { Combobox } from './Combobox'
import { getSubjectDotClass } from '../utils/subjectPresets'
import {
  errorBoxClass,
  fieldErrorClass,
  fieldErrorTextClass,
  fieldHelpClass,
  fieldLabelClass,
  inputClass,
  primaryButtonClass,
  secondaryButtonClass,
} from './ui'

// =============================================================================
// TaskForm — crear y editar una tarea (pantallas 04, 10 y 33 de Figma)
// =============================================================================
// Reglas del contrato (§ 2.1):
//   - Solo el TÍTULO es obligatorio.
//   - La materia es opcional: «Sin materia» = `subjectId: null`.
//   - La hora es opcional y exige fecha. Sin hora, la tarea vence a las 23:59.
// -----------------------------------------------------------------------------

interface TaskFormProps {
  initialValues: TaskFormValues
  submitLabel: string
  subjects: Subject[]
  // Devuelve el Result de la API: así el formulario puede mostrar el mensaje
  // del servidor DENTRO del modal (antes solo recibía true/false y el error se
  // pintaba en el aviso de la página, oculto detrás del fondo del modal).
  // `unknown`: al formulario no le importa QUÉ valor devuelve en caso de éxito.
  onSubmit: (values: TaskFormValues) => Promise<ApiResult<unknown>>
  onCancel?: () => void
  // Crear una materia desde el propio campo (Combobox, Figma 67). Sin esto, el campo solo elige.
  onCreateSubject?: (name: string) => Promise<Subject | null>
}

const PRIORITY_OPTIONS: Priority[] = ['low', 'medium', 'high']

export function TaskForm({ initialValues, submitLabel, subjects, onSubmit, onCancel, onCreateSubject }: TaskFormProps) {
  const [values, setValues] = useState<TaskFormValues>(initialValues)
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  function setField<K extends keyof TaskFormValues>(field: K, value: TaskFormValues[K]) {
    setValues((prev) => ({ ...prev, [field]: value }))
  }

  // Cambiar la fecha puede afectar a la hora: sin fecha no puede haber hora.
  function setDueDate(dueDate: string | null) {
    setValues((prev) => ({ ...prev, dueDate, dueTime: dueDate ? prev.dueTime : null }))
  }

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()

    if (values.title.trim() === '') {
      setError('El título de la tarea es obligatorio.')
      return
    }

    // Mismo límite que el backend: avisamos sin gastar una petición.
    if (isTitleTooLong(values.title)) {
      setError(TITLE_TOO_LONG_MESSAGE)
      return
    }

    // Tarea nueva: la descripción escrita a mano tiene tope (Q-05). El contador ya lo muestra junto al campo.
    if (descriptionExceedsLimit(values.description)) {
      setError(DESCRIPTION_TOO_LONG_MESSAGE)
      return
    }

    // Validamos ANTES de llamar al servidor: si la materia no existe (fue
    // borrada) el backend respondería 400; mejor avisar ya y explicar qué hacer.
    // `null` (Sin materia) es válido.
    if (values.subjectId !== null && !subjects.some((s) => s.id === values.subjectId)) {
      setError('Elige una materia o «Sin materia» para la tarea.')
      return
    }

    setError('')
    setSubmitting(true)
    const result = await onSubmit({ ...values, title: values.title.trim() })
    setSubmitting(false)

    if (result.ok) {
      setValues(initialValues)
    } else {
      // Conservamos lo escrito y mostramos el motivo aquí mismo.
      setError(result.error.message)
    }
  }

  // ¿La materia guardada en la tarea sigue existiendo? Si no, un <select>
  // controlado con un valor que no está entre sus opciones MUESTRA la primera
  // opción, pero el estado conserva el valor viejo: la interfaz mentiría.
  // Contador del título: aparece al acercarse al límite y se pone en rojo al
  // pasarlo. No usamos el atributo `maxLength` del <input> porque recorta en
  // silencio lo que se pega: la persona perdería texto sin enterarse.
  const currentTitleLength = titleLength(values.title)
  const titleTooLong = currentTitleLength > TITLE_MAX_LENGTH
  const showTitleCounter = currentTitleLength >= TITLE_COUNTER_FROM

  const subjectMissing = values.subjectId !== null && !subjects.some((s) => s.id === values.subjectId)

  // Atajos de fecha: elegir "Hoy" con un clic es más rápido que abrir el
  // selector (heurística de Nielsen "flexibilidad y eficiencia de uso").
  const today = getTodayString()
  const dateShortcuts: Array<{ label: string; value: string | null }> = [
    { label: 'Hoy', value: today },
    { label: 'Mañana', value: addDays(today, 1) },
    { label: 'En 1 semana', value: addDays(today, 7) },
    { label: 'Sin fecha', value: null },
  ]

  const chipClass = (active: boolean) =>
    `inline-flex items-center min-h-11 md:min-h-0 md:py-1.5 px-3 rounded-full text-label-small transition-colors ${
      active ? 'bg-accent-soft text-accent-text' : 'border border-border-subtle text-text-secondary hover:bg-bg-surface-hover'
    }`

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {error && (
        <div role="alert" className={errorBoxClass}>
          {error}
        </div>
      )}

      <div>
        <label htmlFor="title" className={fieldLabelClass}>
          Título
        </label>
        <input
          id="title"
          type="text"
          value={values.title}
          onChange={(e) => setField('title', e.target.value)}
          placeholder="Ej.: Preparar presentación de BD"
          className={`${inputClass} ${titleTooLong ? fieldErrorClass : ''}`}
          aria-describedby="title-help"
          aria-invalid={titleTooLong}
          autoFocus
        />
        <p id="title-help" className={`flex justify-between gap-3 ${titleTooLong ? fieldErrorTextClass : fieldHelpClass}`}>
          <span>{titleTooLong ? TITLE_TOO_LONG_MESSAGE : 'Es lo único obligatorio. Lo demás puedes completarlo después.'}</span>
          {showTitleCounter && (
            <span aria-live="polite" className="shrink-0 tabular-nums">
              {currentTitleLength}/{TITLE_MAX_LENGTH}
            </span>
          )}
        </p>
      </div>

      <DescriptionField id="description" value={values.description} onChange={(next) => setField('description', next)} taskTitle={values.title} />

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label htmlFor="task-subject" className={fieldLabelClass}>
            Materia <span className="text-text-muted">(opcional)</span>
          </label>
          {/* Combobox: se escribe para filtrar y, si no existe, se crea sin salir del formulario. */}
          <Combobox
            id="task-subject"
            value={subjectMissing ? null : values.subjectId}
            options={subjects.map((s) => ({ id: s.id, name: s.name, dotClass: getSubjectDotClass(s.color) }))}
            onChange={(id) => setField('subjectId', id)}
            onCreate={
              onCreateSubject &&
              (async (name) => {
                const made = await onCreateSubject(name)
                return made ? { id: made.id, name: made.name, dotClass: getSubjectDotClass(made.color) } : null
              })
            }
            emptyLabel="Sin materia"
            placeholder="Buscar o crear materia…"
            createLabel={(query) => `Crear materia «${query}»`}
          />
          {/* La materia guardada ya no existe (la borraron): se avisa en vez de mentir con «Sin materia». */}
          {subjectMissing && <p className={fieldErrorTextClass}>La materia de esta tarea se borró. Elige otra.</p>}
        </div>

        <div>
          <label htmlFor="task-priority" className={fieldLabelClass}>
            Prioridad
          </label>
          <select id="task-priority" value={values.priority} onChange={(e) => setField('priority', e.target.value as Priority)} className={inputClass}>
            {PRIORITY_OPTIONS.map((priority) => (
              <option key={priority} value={priority}>
                {PRIORITY_CONFIG[priority].label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label htmlFor="task-due-date" className={fieldLabelClass}>
            Fecha límite
          </label>
          <input
            id="task-due-date"
            type="date"
            value={values.dueDate ?? ''}
            onChange={(e) => setDueDate(e.target.value || null)}
            className={inputClass}
          />
        </div>

        <div>
          <label htmlFor="task-due-time" className={fieldLabelClass}>
            Hora <span className="text-text-muted">(opcional)</span>
          </label>
          <input
            id="task-due-time"
            type="time"
            value={values.dueTime ?? ''}
            onChange={(e) => setField('dueTime', e.target.value || null)}
            // Una hora sin fecha no está permitida (contrato § 2.1).
            disabled={values.dueDate === null}
            aria-describedby="task-due-time-help"
            className={inputClass}
          />
        </div>
      </div>

      <div className="-mt-3 space-y-2">
        <div className="flex flex-wrap gap-1.5">
          {dateShortcuts.map((shortcut) => {
            const active = values.dueDate === shortcut.value
            return (
              <button key={shortcut.label} type="button" aria-pressed={active} onClick={() => setDueDate(shortcut.value)} className={chipClass(active)}>
                {shortcut.label}
              </button>
            )
          })}
          {values.dueTime !== null && (
            <button type="button" onClick={() => setField('dueTime', null)} className={chipClass(false)}>
              Quitar hora (fin del día)
            </button>
          )}
        </div>
        <p id="task-due-time-help" className={fieldHelpClass}>
          {values.dueDate === null
            ? 'Elige una fecha para poder poner una hora.'
            : values.dueTime === null
              ? 'Fin del día: sin hora, vence a las 23:59.'
              : `Vence a las ${values.dueTime}.`}
        </p>
      </div>

      <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3 pt-1.5">
        <p className="hidden sm:block text-badge text-text-muted">Enter para crear · Esc para cancelar</p>
        <div className="flex items-center justify-end gap-2.5">
          {onCancel && (
            <button type="button" onClick={onCancel} className={secondaryButtonClass}>
              Cancelar
            </button>
          )}
          <button type="submit" disabled={submitting || descriptionExceedsLimit(values.description)} className={primaryButtonClass}>
            {submitting ? 'Guardando...' : submitLabel}
          </button>
        </div>
      </div>
    </form>
  )
}
