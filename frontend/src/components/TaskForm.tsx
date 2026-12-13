import { useState } from 'react'
import type { SubmitEvent } from 'react'
import type { ApiResult } from '../api/client'
import type { Priority, Subject, TaskFormValues } from '../types'
import { addDays, getTodayString } from '../utils/date'
import { PRIORITY_CONFIG } from '../utils/priorityStyles'
import { errorBoxClass, fieldLabelClass, ghostButtonClass, inputClass, primaryButtonClass } from './ui'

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
}

const PRIORITY_OPTIONS: Priority[] = ['low', 'medium', 'high']

export function TaskForm({ initialValues, submitLabel, subjects, onSubmit, onCancel }: TaskFormProps) {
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
    `inline-flex items-center min-h-11 md:min-h-8 px-3 rounded-full text-label-small transition-colors ${
      active ? 'bg-accent-soft text-accent-text' : 'border border-border-strong text-text-secondary hover:bg-bg-surface-hover'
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
          className={inputClass}
          autoFocus
        />
      </div>

      <div>
        <label htmlFor="description" className={fieldLabelClass}>
          Notas <span className="normal-case tracking-normal">(opcional)</span>
        </label>
        <textarea
          id="description"
          value={values.description}
          onChange={(e) => setField('description', e.target.value)}
          placeholder="Apuntes, enlaces, qué capítulo repasar..."
          rows={2}
          className={`${inputClass} resize-none`}
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label htmlFor="task-subject" className={fieldLabelClass}>
            Materia <span className="normal-case tracking-normal">(opcional)</span>
          </label>
          <select
            id="task-subject"
            // El <select> trabaja con texto: «Sin materia» es '' y se traduce a null.
            value={values.subjectId ?? ''}
            onChange={(e) => setField('subjectId', e.target.value === '' ? null : e.target.value)}
            aria-invalid={subjectMissing}
            className={`${inputClass} ${subjectMissing ? 'border-status-warning text-status-warning-text' : ''}`}
          >
            {/* Opción "honesta" para el valor que ya no existe. `disabled`
                impide volver a elegirla una vez cambiada. */}
            {subjectMissing && (
              <option value={values.subjectId ?? ''} disabled>
                Materia eliminada: elige otra
              </option>
            )}
            <option value="">Sin materia</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          {/* role="group" + aria-labelledby: un lector de pantalla anuncia
              "Prioridad" al entrar en este grupo de botones. */}
          <span id="priority-label" className={fieldLabelClass}>
            Prioridad
          </span>
          <div role="group" aria-labelledby="priority-label" className="grid grid-cols-3 gap-1 p-1 rounded-full bg-bg-column">
            {PRIORITY_OPTIONS.map((priority) => {
              const info = PRIORITY_CONFIG[priority]
              const active = values.priority === priority
              return (
                <button
                  key={priority}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setField('priority', priority)}
                  className={`flex items-center justify-center gap-1.5 min-h-11 md:min-h-8 rounded-full text-label-small transition-colors ${
                    active ? `${info.activeClass} shadow-sm` : 'text-text-secondary hover:text-text-primary'
                  }`}
                >
                  <span className={`size-1.5 rounded-full ${info.dotClass}`} />
                  {info.label}
                </button>
              )
            })}
          </div>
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
            Hora <span className="normal-case tracking-normal">(opcional)</span>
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
        <p id="task-due-time-help" className="text-annotation text-text-muted">
          {values.dueDate === null
            ? 'Elige una fecha para poder poner una hora.'
            : values.dueTime === null
              ? 'Fin del día: sin hora, vence a las 23:59.'
              : `Vence a las ${values.dueTime}.`}
        </p>
      </div>

      <div className="pt-4 flex items-center justify-end gap-2 border-t border-border-subtle">
        {onCancel && (
          <button type="button" onClick={onCancel} className={ghostButtonClass}>
            Cancelar
          </button>
        )}
        <button type="submit" disabled={submitting} className={primaryButtonClass}>
          {submitting ? 'Guardando...' : submitLabel}
        </button>
      </div>
    </form>
  )
}
