import { useState } from 'react'
import type { FormEvent } from 'react'
import type { Priority, Subject, TaskFormValues } from '../types'

interface TaskFormProps {
  initialValues: TaskFormValues
  submitLabel: string
  subjects: Subject[]
  onSubmit: (values: TaskFormValues) => Promise<boolean>
  onCancel?: () => void
  isInline?: boolean
}

export function TaskForm({
  initialValues,
  submitLabel,
  subjects,
  onSubmit,
  onCancel,
  isInline = false,
}: TaskFormProps) {
  const [values, setValues] = useState<TaskFormValues>(initialValues)
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  function setField<K extends keyof TaskFormValues>(field: K, value: TaskFormValues[K]) {
    setValues((prev) => ({ ...prev, [field]: value }))
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (values.title.trim() === '') {
      setError('El título de la tarea es obligatorio.')
      return
    }

    if (!values.subjectId && subjects.length > 0) {
      setField('subjectId', subjects[0].id)
    }

    setError('')
    setSubmitting(true)
    const ok = await onSubmit({ ...values, title: values.title.trim() })
    setSubmitting(false)

    if (ok) {
      setValues(initialValues)
    }
  }

  const priorityOptions: Array<{ value: Priority; label: string; dot: string; activeClass: string }> = [
    {
      value: 'low',
      label: 'Baja',
      dot: 'bg-slate-400',
      activeClass: 'border-slate-400 bg-slate-500/20 text-slate-200',
    },
    {
      value: 'medium',
      label: 'Media',
      dot: 'bg-amber-400',
      activeClass: 'border-amber-400 bg-amber-500/20 text-amber-200',
    },
    {
      value: 'high',
      label: 'Alta',
      dot: 'bg-rose-400 shadow-[0_0_6px_rgba(244,63,94,0.6)]',
      activeClass: 'border-rose-400 bg-rose-500/20 text-rose-200',
    },
  ]

  return (
    <form
      onSubmit={handleSubmit}
      className={`relative rounded-2xl border transition-all ${
        isInline
          ? 'bg-slate-900/70 border-cyan-500/30 p-4 shadow-xl shadow-blue-950/30 backdrop-blur-xl'
          : 'bg-slate-900/90 border-white/[0.12] p-5 shadow-2xl shadow-blue-950/60 backdrop-blur-2xl'
      }`}
    >
      {error && (
        <div className="mb-3.5 rounded-xl bg-rose-500/15 border border-rose-500/30 px-3.5 py-2 text-xs text-rose-300 flex items-center gap-2">
          <svg className="w-4 h-4 shrink-0 text-rose-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
          </svg>
          {error}
        </div>
      )}

      {/* Title Input */}
      <div>
        <input
          id="title"
          type="text"
          value={values.title}
          onChange={(e) => setField('title', e.target.value)}
          placeholder="Nombre de la tarea (ej.: Preparar presentación de BD)"
          className="w-full bg-transparent text-base font-semibold text-white placeholder-slate-500 focus:outline-none pb-2 border-b border-white/[0.08] focus:border-cyan-400 transition-colors"
          autoFocus
        />
      </div>

      {/* Description Input */}
      <div className="mt-3">
        <textarea
          id="description"
          value={values.description}
          onChange={(e) => setField('description', e.target.value)}
          placeholder="Añade una descripción o notas de clase... (opcional)"
          rows={2}
          className="w-full bg-transparent text-xs text-slate-300 placeholder-slate-500 focus:outline-none resize-none leading-relaxed"
        />
      </div>

      {/* Controls Row: Subject, Priority, Due Date */}
      <div className="mt-4 pt-3.5 border-t border-white/[0.06] grid grid-cols-1 sm:grid-cols-3 gap-3">
        {/* Subject dropdown */}
        <div>
          <label htmlFor="task-subject" className="block text-[10px] font-semibold tracking-wider text-slate-400 uppercase mb-1">
            Etiqueta / Materia
          </label>
          <select
            id="task-subject"
            value={values.subjectId}
            onChange={(e) => setField('subjectId', e.target.value)}
            className="w-full rounded-xl bg-white/[0.04] border border-white/10 px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:ring-1 focus:ring-cyan-500/50 focus:border-cyan-400"
          >
            {subjects.map((s) => (
              <option key={s.id} value={s.id} className="bg-slate-900 text-slate-200">
                {s.name}
              </option>
            ))}
          </select>
        </div>

        {/* Priority Segmented Button */}
        <div>
          <label className="block text-[10px] font-semibold tracking-wider text-slate-400 uppercase mb-1">
            Prioridad
          </label>
          <div className="grid grid-cols-3 gap-1 p-0.5 rounded-xl bg-white/[0.03] border border-white/[0.06]">
            {priorityOptions.map((opt) => {
              const active = values.priority === opt.value
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setField('priority', opt.value)}
                  className={`flex items-center justify-center gap-1.5 py-1 px-1.5 rounded-lg text-[11px] font-medium transition-all ${
                    active
                      ? `${opt.activeClass} border shadow-xs`
                      : 'text-slate-400 hover:text-slate-200 border border-transparent'
                  }`}
                >
                  <span className={`w-1.5 h-1.5 rounded-full ${opt.dot}`} />
                  {opt.label}
                </button>
              )
            })}
          </div>
        </div>

        {/* Due Date */}
        <div>
          <label htmlFor="task-due-date" className="block text-[10px] font-semibold tracking-wider text-slate-400 uppercase mb-1">
            Fecha límite
          </label>
          <input
            id="task-due-date"
            type="date"
            value={values.dueDate ?? ''}
            onChange={(e) => setField('dueDate', e.target.value || null)}
            className="w-full rounded-xl bg-white/[0.04] border border-white/10 px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:ring-1 focus:ring-cyan-500/50 focus:border-cyan-400 [color-scheme:dark]"
          />
        </div>
      </div>

      {/* Action Buttons */}
      <div className="mt-4 pt-3 flex items-center justify-end gap-2">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="px-3.5 py-1.5 rounded-xl text-xs font-medium text-slate-400 hover:text-white hover:bg-white/[0.08] transition-colors"
          >
            Cancelar
          </button>
        )}
        <button
          type="submit"
          disabled={submitting}
          className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold text-white bg-gradient-to-r from-blue-600 via-sky-600 to-cyan-500 shadow-md shadow-blue-500/25 hover:brightness-110 active:scale-[0.99] transition-all disabled:opacity-50 cursor-pointer border border-white/15"
        >
          {submitting ? (
            <>
              <svg className="animate-spin w-3.5 h-3.5" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
              </svg>
              Guardando...
            </>
          ) : (
            submitLabel
          )}
        </button>
      </div>
    </form>
  )
}
