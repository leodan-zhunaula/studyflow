import { useState } from 'react'
import type { SubmitEvent } from 'react'
import type { ApiResult } from '../api/client'
import type { Subject } from '../types'
import { Modal } from './Modal'
import { dangerButtonClass, errorBoxClass, ghostButtonClass, inputClass, secondaryButtonClass } from './ui'

// =============================================================================
// DeleteSubjectModal — borrar una materia que TIENE tareas (pantalla 27)
// =============================================================================
// Regla de negocio: una materia con tareas no se borra «a secas» (la API
// respondería 409). En vez de un callejón sin salida, la ventana ofrece las
// salidas que el contrato ya soporta (§ 3.3):
//   a) Fusionar: las tareas pasan a otra materia (?tasks=merge&into=ID).
//   b) Dejar sin materia: las tareas siguen existiendo, sin materia (?tasks=unassign).
//   c) Reasignar una por una: se cierra la ventana y se muestran las tareas de
//      la materia para editarlas a mano; después se borra la materia vacía.
// App hace las llamadas a la API; aquí solo se elige.
// -----------------------------------------------------------------------------

// Lo que elige la persona. Unión discriminada por `type` (ver viewTypes.ts).
export type DeleteChoice = { type: 'merge'; intoSubjectId: string } | { type: 'unassign' }

interface DeleteSubjectModalProps {
  subject: Subject // la que se quiere borrar
  taskCount: number
  otherSubjects: Subject[] // posibles destinos de la fusión (todas menos `subject`)
  onCancel: () => void
  onConfirm: (choice: DeleteChoice) => Promise<ApiResult<unknown>>
  // «Reasignar una por una»: App cierra esta ventana y filtra por la materia.
  onReviewOneByOne: () => void
}

export function DeleteSubjectModal({ subject, taskCount, otherSubjects, onCancel, onConfirm, onReviewOneByOne }: DeleteSubjectModalProps) {
  const hasOthers = otherSubjects.length > 0
  // Sin otras materias no hay con quién fusionar: la única salida es «Sin materia».
  const [mode, setMode] = useState<'merge' | 'unassign'>(hasOthers ? 'merge' : 'unassign')
  const [targetId, setTargetId] = useState(otherSubjects[0]?.id ?? '')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const plural = taskCount === 1 ? 'tarea' : 'tareas'
  const possessive = taskCount === 1 ? 'su tarea' : 'sus tareas'

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()

    const choice: DeleteChoice = mode === 'merge' ? { type: 'merge', intoSubjectId: targetId } : { type: 'unassign' }

    setError('')
    setSaving(true)
    const result = await onConfirm(choice)
    setSaving(false)
    // Si salió bien, App cierra el modal. Si no, mostramos el motivo aquí.
    if (!result.ok) setError(result.error.message)
  }

  const optionClass = (active: boolean) =>
    `rounded-md border p-3.5 transition-colors ${active ? 'border-accent-default bg-accent-soft' : 'border-border-strong'}`

  return (
    <Modal eyebrow="Borrar materia" title={`«${subject.name}» tiene ${taskCount} ${plural}`} onClose={onCancel}>
      <form onSubmit={handleSubmit} className="space-y-5">
        <p className="text-body text-text-secondary">
          Una materia con tareas no se puede borrar sin decidir qué pasa con {possessive}. Elige una opción:
          «{subject.name}» se borrará y {possessive} {taskCount === 1 ? 'se conservará' : 'se conservarán'}.
        </p>

        {error && (
          <p role="alert" className={errorBoxClass}>
            {error}
          </p>
        )}

        {/* fieldset + legend agrupa las opciones (Gestalt: región común)
            y los lectores de pantalla anuncian la pregunta al entrar. */}
        <fieldset className="space-y-3">
          <legend className="mb-2 text-overline uppercase tracking-wide text-text-muted">¿Qué hago con {possessive}?</legend>

          <div className={`${optionClass(mode === 'merge')} ${hasOthers ? '' : 'opacity-60'}`}>
            <label className="flex items-center gap-2.5 text-label text-text-primary cursor-pointer">
              <input
                type="radio"
                name="delete-subject-mode"
                checked={mode === 'merge'}
                disabled={!hasOthers}
                onChange={() => setMode('merge')}
                className="accent-accent-strong"
              />
              Fusionar con otra materia
            </label>
            {hasOthers ? (
              <div className="mt-2.5 pl-6">
                <label htmlFor="merge-target" className="sr-only">
                  Materia de destino
                </label>
                <select
                  id="merge-target"
                  value={targetId}
                  onChange={(e) => {
                    setTargetId(e.target.value)
                    setMode('merge')
                  }}
                  className={inputClass}
                >
                  {otherSubjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <p className="mt-1 pl-6 text-annotation text-text-muted">No hay otras materias todavía.</p>
            )}
          </div>

          <div className={optionClass(mode === 'unassign')}>
            <label className="flex items-center gap-2.5 text-label text-text-primary cursor-pointer">
              <input
                type="radio"
                name="delete-subject-mode"
                checked={mode === 'unassign'}
                onChange={() => setMode('unassign')}
                className="accent-accent-strong"
              />
              Dejar sin materia
            </label>
            <p className="mt-1 pl-6 text-annotation text-text-secondary">
              {taskCount === 1 ? 'La tarea queda' : 'Las tareas quedan'} en «Sin materia»; podrás asignarle{taskCount === 1 ? '' : 's'} otra después.
            </p>
          </div>
        </fieldset>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-4 border-t border-border-subtle">
          {/* Salida «manual»: no borra nada, solo cierra y muestra las tareas. */}
          <button type="button" onClick={onReviewOneByOne} className={secondaryButtonClass}>
            Reasignar una por una
          </button>
          <div className="flex flex-col-reverse sm:flex-row gap-2">
            <button type="button" onClick={onCancel} className={ghostButtonClass}>
              Cancelar
            </button>
            <button type="submit" disabled={saving} className={dangerButtonClass}>
              {saving
                ? 'Borrando...'
                : mode === 'merge'
                  ? `Fusionar ${taskCount} ${plural} y borrar`
                  : `Dejar ${taskCount} ${plural} sin materia y borrar`}
            </button>
          </div>
        </div>
      </form>
    </Modal>
  )
}
