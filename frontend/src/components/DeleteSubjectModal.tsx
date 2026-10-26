import { useState } from 'react'
import type { SubmitEvent } from 'react'
import type { ApiResult } from '../api/client'
import type { Subject } from '../types'
import { Modal } from './Modal'

// =============================================================================
// DeleteSubjectModal — aviso al intentar borrar una materia CON tareas
// =============================================================================
// Regla de negocio: una materia con al menos una tarea NO se puede borrar.
// En vez de un simple "no se puede" (callejón sin salida), el aviso ofrece la
// salida (Nielsen: ayudar a recuperarse de los errores):
//   a) mover sus tareas a otra materia que ya existe, o
//   b) crear una materia nueva y moverlas ahí.
// Así la materia queda libre y se borra. App hace las llamadas a la API.
// -----------------------------------------------------------------------------

// Lo que elige el usuario. Unión discriminada por `type` (ver viewTypes.ts).
export type ReassignTarget = { type: 'existing'; subjectId: string } | { type: 'new'; name: string }

interface DeleteSubjectModalProps {
  subject: Subject // la que se quiere borrar
  taskCount: number
  otherSubjects: Subject[] // posibles destinos (todas menos `subject`)
  onCancel: () => void
  onConfirm: (target: ReassignTarget) => Promise<ApiResult<unknown>>
}

const inputClass =
  'w-full rounded-xl bg-white/[0.04] border border-white/10 px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-cyan-500/40 focus:border-cyan-400/60 transition-all disabled:opacity-40'

export function DeleteSubjectModal({ subject, taskCount, otherSubjects, onCancel, onConfirm }: DeleteSubjectModalProps) {
  const hasOthers = otherSubjects.length > 0
  // Si no hay otra materia a la que mover, la única opción es crear una nueva.
  const [mode, setMode] = useState<'existing' | 'new'>(hasOthers ? 'existing' : 'new')
  const [targetId, setTargetId] = useState(otherSubjects[0]?.id ?? '')
  const [newName, setNewName] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const plural = taskCount === 1 ? 'tarea' : 'tareas'
  const possessive = taskCount === 1 ? 'su tarea' : 'sus tareas'

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()

    if (mode === 'new' && newName.trim() === '') {
      setError('Escribe el nombre de la nueva materia.')
      return
    }

    const target: ReassignTarget =
      mode === 'existing' ? { type: 'existing', subjectId: targetId } : { type: 'new', name: newName.trim() }

    setError('')
    setSaving(true)
    const result = await onConfirm(target)
    setSaving(false)
    // Si salió bien, App cierra el modal. Si no, mostramos el motivo aquí.
    if (!result.ok) setError(result.error.message)
  }

  return (
    <Modal eyebrow="No se puede borrar" title={`«${subject.name}» tiene ${taskCount} ${plural}`} onClose={onCancel}>
      <form onSubmit={handleSubmit} className="space-y-5">
        <p className="text-sm text-slate-300 leading-relaxed">
          Una materia con tareas asociadas no se puede borrar. Si quieres, puedes{' '}
          <strong className="text-white">reasignar {possessive}</strong> a otra materia o crear una nueva: así{' '}
          «{subject.name}» quedará libre y se borrará.
        </p>

        {error && (
          <p role="alert" className="rounded-xl bg-rose-500/15 border border-rose-500/30 px-3 py-2 text-xs text-rose-300">
            {error}
          </p>
        )}

        {/* fieldset + legend agrupa las dos opciones (Gestalt: región común)
            y los lectores de pantalla anuncian la pregunta al entrar. */}
        <fieldset className="space-y-3">
          <legend className="label-mono text-slate-400 mb-2">¿Qué hago con {possessive}?</legend>

          <div
            className={`rounded-2xl border p-3.5 transition-colors ${
              mode === 'existing' ? 'border-cyan-400/40 bg-cyan-500/[0.05]' : 'border-white/[0.08]'
            } ${hasOthers ? '' : 'opacity-50'}`}
          >
            <label className="flex items-center gap-2.5 text-sm text-slate-100 cursor-pointer">
              <input
                type="radio"
                name="reassign-mode"
                checked={mode === 'existing'}
                disabled={!hasOthers}
                onChange={() => setMode('existing')}
                className="accent-cyan-400"
              />
              Mover a una materia existente
            </label>
            {hasOthers ? (
              <div className="mt-2.5 pl-6">
                <label htmlFor="reassign-target" className="sr-only">
                  Materia de destino
                </label>
                <select
                  id="reassign-target"
                  value={targetId}
                  onChange={(e) => {
                    setTargetId(e.target.value)
                    setMode('existing')
                  }}
                  className={inputClass}
                >
                  {otherSubjects.map((s) => (
                    <option key={s.id} value={s.id} className="bg-slate-900">
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <p className="mt-1 pl-6 text-xs text-slate-500">No hay otras materias todavía.</p>
            )}
          </div>

          <div
            className={`rounded-2xl border p-3.5 transition-colors ${
              mode === 'new' ? 'border-cyan-400/40 bg-cyan-500/[0.05]' : 'border-white/[0.08]'
            }`}
          >
            <label className="flex items-center gap-2.5 text-sm text-slate-100 cursor-pointer">
              <input
                type="radio"
                name="reassign-mode"
                checked={mode === 'new'}
                onChange={() => setMode('new')}
                className="accent-cyan-400"
              />
              Crear una materia nueva
            </label>
            <div className="mt-2.5 pl-6">
              <label htmlFor="reassign-new-name" className="sr-only">
                Nombre de la nueva materia
              </label>
              <input
                id="reassign-new-name"
                type="text"
                value={newName}
                // Escribir aquí selecciona esta opción automáticamente.
                onChange={(e) => {
                  setNewName(e.target.value)
                  setMode('new')
                }}
                placeholder="Ej.: Arquitectura de Software"
                className={inputClass}
              />
            </div>
          </div>
        </fieldset>

        <div className="pt-2 flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2 border-t border-white/[0.06]">
          <button
            type="button"
            onClick={onCancel}
            className="mt-3 px-4 py-2 rounded-full text-sm text-slate-400 hover:text-white hover:bg-white/[0.06] transition-colors"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={saving}
            className="mt-3 px-5 py-2 rounded-full text-sm font-semibold text-white bg-gradient-to-r from-rose-600 to-rose-500 shadow-lg shadow-rose-500/20 hover:brightness-110 active:scale-[0.98] transition-all disabled:opacity-50 border border-white/15"
          >
            {saving ? 'Moviendo...' : `Mover ${taskCount} ${plural} y borrar`}
          </button>
        </div>
      </form>
    </Modal>
  )
}
