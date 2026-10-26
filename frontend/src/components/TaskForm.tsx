import { useState } from 'react'
import type { SubmitEvent } from 'react'
import type { ApiResult } from '../api/client'
import type { Priority, Subject, TaskFormValues } from '../types'
import { addDays, getTodayString } from '../utils/date'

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

const PRIORITY_OPTIONS: Array<{ value: Priority; label: string; dot: string; activeClass: string }> = [
  {
    value: 'low',
    label: 'Baja',
    dot: 'bg-slate-400',
    activeClass: 'border-slate-400/60 bg-slate-500/20 text-slate-100',
  },
  {
    value: 'medium',
    label: 'Media',
    dot: 'bg-amber-400',
    activeClass: 'border-amber-400/60 bg-amber-500/15 text-amber-200',
  },
  {
    value: 'high',
    label: 'Alta',
    dot: 'bg-rose-400 shadow-[0_0_6px_rgba(244,63,94,0.6)]',
    activeClass: 'border-rose-400/60 bg-rose-500/15 text-rose-200',
  },
]

const inputClass =
  'w-full rounded-xl bg-white/[0.04] border border-white/10 px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-cyan-500/40 focus:border-cyan-400/60 transition-all'

export function TaskForm({ initialValues, submitLabel, subjects, onSubmit, onCancel }: TaskFormProps) {
  const [values, setValues] = useState<TaskFormValues>(initialValues)
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  function setField<K extends keyof TaskFormValues>(field: K, value: TaskFormValues[K]) {
    setValues((prev) => ({ ...prev, [field]: value }))
  }

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()

    if (values.title.trim() === '') {
      setError('El título de la tarea es obligatorio.')
      return
    }

    // Antes se hacía setField('subjectId', ...) y se enviaba `values` justo
    // después, pero setState NO cambia `values` al instante (se aplica en el
    // siguiente render), así que viajaba vacío. Calculamos el valor aquí.
    const subjectId = values.subjectId || subjects[0]?.id || ''

    // Validamos ANTES de llamar al servidor: si la materia no existe (fue
    // borrada) el backend respondería 400; mejor avisar ya y explicar qué hacer.
    if (!subjects.some((s) => s.id === subjectId)) {
      setError(subjects.length === 0 ? 'Primero crea una materia.' : 'Elige una materia para la tarea.')
      return
    }

    setError('')
    setSubmitting(true)
    const result = await onSubmit({ ...values, subjectId, title: values.title.trim() })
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
  const subjectMissing = values.subjectId !== '' && !subjects.some((s) => s.id === values.subjectId)

  // Atajos de fecha: elegir "Hoy" con un clic es más rápido que abrir el
  // selector (heurística de Nielsen "flexibilidad y eficiencia de uso").
  const today = getTodayString()
  const dateShortcuts: Array<{ label: string; value: string | null }> = [
    { label: 'Hoy', value: today },
    { label: 'Mañana', value: addDays(today, 1) },
    { label: 'En 1 semana', value: addDays(today, 7) },
    { label: 'Sin fecha', value: null },
  ]

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {error && (
        <div role="alert" className="rounded-xl bg-rose-500/15 border border-rose-500/30 px-3.5 py-2 text-xs text-rose-300">
          {error}
        </div>
      )}

      <div>
        <label htmlFor="title" className="label-mono text-slate-400 block mb-1.5">
          Título
        </label>
        <input
          id="title"
          type="text"
          value={values.title}
          onChange={(e) => setField('title', e.target.value)}
          placeholder="Ej.: Preparar presentación de BD"
          className={`${inputClass} text-base font-medium`}
          autoFocus
        />
      </div>

      <div>
        <label htmlFor="description" className="label-mono text-slate-400 block mb-1.5">
          Notas <span className="normal-case tracking-normal text-slate-600">(opcional)</span>
        </label>
        <textarea
          id="description"
          value={values.description}
          onChange={(e) => setField('description', e.target.value)}
          placeholder="Apuntes, enlaces, qué capítulo repasar..."
          rows={2}
          className={`${inputClass} resize-none leading-relaxed`}
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label htmlFor="task-subject" className="label-mono text-slate-400 block mb-1.5">
            Materia
          </label>
          <select
            id="task-subject"
            value={values.subjectId}
            onChange={(e) => setField('subjectId', e.target.value)}
            aria-invalid={subjectMissing}
            className={`${inputClass} ${subjectMissing ? 'border-amber-400/60 text-amber-200' : ''}`}
          >
            {/* Opción "honesta" para el valor que ya no existe. `disabled`
                impide volver a elegirla una vez cambiada. */}
            {subjectMissing && (
              <option value={values.subjectId} disabled className="bg-slate-900 text-amber-300">
                Materia eliminada: elige otra
              </option>
            )}
            {subjects.map((s) => (
              <option key={s.id} value={s.id} className="bg-slate-900 text-slate-200">
                {s.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          {/* role="group" + aria-labelledby: un lector de pantalla anuncia
              "Prioridad" al entrar en este grupo de botones. */}
          <span id="priority-label" className="label-mono text-slate-400 block mb-1.5">
            Prioridad
          </span>
          <div role="group" aria-labelledby="priority-label" className="grid grid-cols-3 gap-1 p-1 rounded-full bg-white/[0.03] border border-white/[0.08]">
            {PRIORITY_OPTIONS.map((opt) => {
              const active = values.priority === opt.value
              return (
                <button
                  key={opt.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setField('priority', opt.value)}
                  className={`flex items-center justify-center gap-1.5 py-1.5 rounded-full text-xs font-medium border transition-all ${
                    active ? opt.activeClass : 'border-transparent text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <span className={`w-1.5 h-1.5 rounded-full ${opt.dot}`} />
                  {opt.label}
                </button>
              )
            })}
          </div>
        </div>
      </div>

      <div>
        <label htmlFor="task-due-date" className="label-mono text-slate-400 block mb-1.5">
          Fecha límite
        </label>
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            id="task-due-date"
            type="date"
            value={values.dueDate ?? ''}
            onChange={(e) => setField('dueDate', e.target.value || null)}
            className={`${inputClass} sm:w-44 [color-scheme:dark]`}
          />
          <div className="flex flex-wrap gap-1.5">
            {dateShortcuts.map((shortcut) => {
              const active = values.dueDate === shortcut.value
              return (
                <button
                  key={shortcut.label}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setField('dueDate', shortcut.value)}
                  className={`px-3 py-1.5 rounded-full text-xs border transition-all ${
                    active
                      ? 'border-cyan-400/50 bg-cyan-500/15 text-cyan-200'
                      : 'border-white/10 text-slate-400 hover:text-white hover:border-white/20'
                  }`}
                >
                  {shortcut.label}
                </button>
              )
            })}
          </div>
        </div>
      </div>

      <div className="pt-2 flex items-center justify-end gap-2 border-t border-white/[0.06]">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="mt-3 px-4 py-2 rounded-full text-sm text-slate-400 hover:text-white hover:bg-white/[0.06] transition-colors"
          >
            Cancelar
          </button>
        )}
        <button
          type="submit"
          disabled={submitting}
          className="mt-3 px-5 py-2 rounded-full text-sm font-semibold text-white bg-gradient-to-r from-blue-600 via-sky-600 to-cyan-500 shadow-lg shadow-blue-500/25 hover:brightness-110 active:scale-[0.98] transition-all disabled:opacity-50 border border-white/15"
        >
          {submitting ? 'Guardando...' : submitLabel}
        </button>
      </div>
    </form>
  )
}
