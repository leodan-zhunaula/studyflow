import { useState } from 'react'
import type { ReactNode, SubmitEvent } from 'react'
import type { ApiResult } from '../api/client'
import type { CoursePolicy } from '../api/moodle'
import type { Subject } from '../types'
import { Combobox } from './Combobox'
import { getSubjectDotClass } from '../utils/subjectPresets'
import { Modal } from './Modal'
import { dangerButtonClass, errorBoxClass, primaryButtonClass, secondaryButtonClass } from './ui'

// =============================================================================
// DeleteSubjectModal — borrar una materia que TIENE tareas (pantalla 27 de Figma)
// =============================================================================
// Una materia con tareas no se borra «a secas» (la API respondería 409). La
// ventana ofrece tres salidas, las que el contrato ya soporta (§ 3.3):
//   a) Fusionar con otra materia: las tareas pasan a ella (?tasks=merge&into=ID).
//   b) Reasignar tarea por tarea: se cierra la ventana y se muestran las tareas
//      de la materia para editarlas a mano; después se borra la materia vacía.
//   c) Borrar y dejar las tareas «Sin materia» (?tasks=unassign).
// App hace las llamadas a la API; aquí solo se elige.
//
// Segunda pregunta (Figma 27, backend D-07): si la materia viene de Moodle
// (`Subject.moodleCourseCode`), se pregunta qué pasa en las próximas sincronizaciones:
// «assign» (las tareas siguen yendo a la materia elegida o a «Sin materia») o
// «recreate» (se vuelve a crear la materia al importar). App guarda la respuesta con
// `PUT /moodle/courses/:code` DESPUÉS de borrar; sin esa llamada la siguiente
// sincronización la recrearía.
// -----------------------------------------------------------------------------

// Lo que elige la persona. Unión discriminada por `type` (ver viewTypes.ts).
// `policy` solo se rellena si la materia viene de Moodle (segunda pregunta).
export type DeleteChoice = ({ type: 'merge'; intoSubjectId: string } | { type: 'unassign' }) & { policy?: CoursePolicy }

type Mode = 'merge' | 'review' | 'unassign'

interface DeleteSubjectModalProps {
  subject: Subject // la que se quiere borrar
  taskCount: number
  importedCount: number // cuántas de esas tareas vienen de Moodle
  otherSubjects: Subject[] // posibles destinos de la fusión (todas menos `subject`)
  onCancel: () => void
  onConfirm: (choice: DeleteChoice) => Promise<ApiResult<unknown>>
  // «Reasignar tarea por tarea»: App cierra esta ventana y filtra por la materia.
  onReviewOneByOne: () => void
}

// Iconos de 16 px (trazo de `currentColor`).
function OptionIcon({ path }: { path: string }) {
  return (
    <svg className="size-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d={path} />
    </svg>
  )
}

const ICON_TAG = 'M7 7h.01M3 3h8l10 10a2 2 0 010 2.8l-5.2 5.2a2 2 0 01-2.8 0L3 11V3z'
const ICON_LIST = 'M9 6h11M9 12h11M9 18h11M5 6h.01M5 12h.01M5 18h.01'
const ICON_BAN = 'M18.4 5.6a9 9 0 11-12.8 12.8 9 9 0 0112.8-12.8zM5.6 5.6l12.8 12.8'
const ICON_TRASH = 'M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16'
const ICON_WARNING = 'M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z'

// Tarjeta de opción: radio + icono + título + descripción. La elegida lleva
// borde y fondo de acento (no solo color: el radio también cambia). Vive FUERA
// de DeleteSubjectModal a propósito: si se declarara dentro, React la
// recrearía en cada render y el radio perdería el foco.
function Option({
  active,
  onSelect,
  icon,
  title,
  description,
  disabled = false,
  children,
}: {
  active: boolean
  onSelect: () => void
  icon: string
  title: string
  description: string
  disabled?: boolean
  children?: ReactNode
}) {
  return (
    <div>
      <label
        className={`flex items-start gap-2.5 rounded-md border p-3 transition-colors ${
          active ? 'border-accent-default bg-accent-soft' : 'border-border-strong'
        } ${disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'}`}
      >
        <input type="radio" name="delete-subject-mode" checked={active} disabled={disabled} onChange={onSelect} className="mt-1 accent-accent-strong" />
        <span className="min-w-0">
          <span className="flex items-center gap-1.5 text-label-strong text-text-primary">
            <OptionIcon path={icon} />
            {title}
          </span>
          <span className="mt-0.5 block text-body-small text-text-secondary">{description}</span>
        </span>
      </label>
      {children}
    </div>
  )
}

export function DeleteSubjectModal({
  subject,
  taskCount,
  importedCount,
  otherSubjects,
  onCancel,
  onConfirm,
  onReviewOneByOne,
}: DeleteSubjectModalProps) {
  const hasOthers = otherSubjects.length > 0
  // Sin otras materias no hay con quién fusionar: se empieza en «Sin materia».
  const [mode, setMode] = useState<Mode>(hasOthers ? 'merge' : 'unassign')
  const [targetId, setTargetId] = useState(otherSubjects[0]?.id ?? '')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  // Segunda pregunta: solo para materias de Moodle. Por defecto «assign» (lo que dice Figma).
  const [policy, setPolicy] = useState<CoursePolicy>('assign')
  const fromMoodle = Boolean(subject.moodleCourseCode)

  const plural = taskCount === 1 ? 'tarea' : 'tareas'
  const them = taskCount === 1 ? 'ella' : 'ellas'
  const imported = importedCount > 0 ? ` (${importedCount} ${importedCount === 1 ? 'importada' : 'importadas'} de Moodle)` : ''

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()

    // «Reasignar tarea por tarea» no borra nada todavía: solo cierra y muestra las tareas.
    if (mode === 'review') {
      onReviewOneByOne()
      return
    }

    setError('')
    setSaving(true)
    const withPolicy = fromMoodle ? { policy } : {}
    const result = await onConfirm(mode === 'merge' ? { type: 'merge', intoSubjectId: targetId, ...withPolicy } : { type: 'unassign', ...withPolicy })
    setSaving(false)
    // Si salió bien, App cierra el modal. Si no, mostramos el motivo aquí.
    if (!result.ok) setError(result.error.message)
  }

  const confirmLabel = saving
    ? 'Borrando...'
    : mode === 'merge'
      ? 'Fusionar y borrar'
      : mode === 'review'
        ? 'Reasignar una por una'
        : 'Borrar y dejar sin materia'

  return (
    <Modal
      title={`¿Borrar «${subject.name}»?`}
      onClose={onCancel}
      icon={
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-status-warning-soft text-status-warning-text">
          <OptionIcon path={ICON_WARNING} />
        </span>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <p className="text-body-small text-text-secondary">
          Tiene {taskCount} {plural}
          {imported}. Si solo la borras, {taskCount === 1 ? 'esa tarea quedaría' : 'esas tareas quedarían'} «Sin materia» y será más difícil
          filtrarlas. ¿Qué hacemos con {them}?
        </p>

        {error && (
          <p role="alert" className={errorBoxClass}>
            {error}
          </p>
        )}

        {/* fieldset + legend agrupa las opciones (Gestalt: región común)
            y los lectores de pantalla anuncian la pregunta al entrar. */}
        <fieldset className="space-y-2.5">
          <legend className="sr-only">¿Qué hago con {taskCount === 1 ? 'su tarea' : 'sus tareas'}?</legend>

          <Option
            active={mode === 'merge'}
            onSelect={() => setMode('merge')}
            icon={ICON_TAG}
            title="Fusionar con otra materia"
            description={`Mueve ${taskCount === 1 ? 'la tarea' : `las ${taskCount} tareas`} a la materia que elijas y borra «${subject.name}».`}
            disabled={!hasOthers}
          >
            {hasOthers ? (
              <div className="mt-2">
                <label htmlFor="merge-target" className="sr-only">
                  Materia de destino
                </label>
                <Combobox
                  id="merge-target"
                  value={targetId}
                  options={otherSubjects.map((o) => ({ id: o.id, name: o.name, dotClass: getSubjectDotClass(o.color) }))}
                  onChange={(id) => {
                    if (id) setTargetId(id)
                    setMode('merge')
                  }}
                  placeholder="Buscar materia…"
                />
              </div>
            ) : (
              <p className="mt-1 text-annotation text-text-muted">No hay otras materias todavía.</p>
            )}
          </Option>

          <Option
            active={mode === 'review'}
            onSelect={() => setMode('review')}
            icon={ICON_LIST}
            title="Reasignar tarea por tarea"
            description="Eliges una materia para cada tarea antes de borrar."
          />

          <Option
            active={mode === 'unassign'}
            onSelect={() => setMode('unassign')}
            icon={ICON_BAN}
            title="Borrar y dejar las tareas «Sin materia»"
            description={taskCount === 1 ? 'La tarea se conserva sin materia.' : 'Las tareas se conservan sin materia.'}
          />
        </fieldset>

        {fromMoodle && mode !== 'review' && (
          <fieldset className="space-y-1.5 rounded-md bg-bg-column p-3.5">
            <legend className="sr-only">¿Qué pasa en las próximas sincronizaciones?</legend>
            <p className="text-body-small text-text-primary">
              Esta materia viene de Moodle ({subject.moodleCourseCode}). En las próximas sincronizaciones:
            </p>
            <label className="flex cursor-pointer items-center gap-2 text-body-small text-text-secondary">
              <input type="radio" name="course-policy" checked={policy === 'assign'} onChange={() => setPolicy('assign')} className="accent-accent-strong" />
              {mode === 'merge' ? 'Asignar sus tareas a la materia con la que la fusiono' : 'Dejar sus tareas «Sin materia»'}
            </label>
            <label className="flex cursor-pointer items-center gap-2 text-body-small text-text-secondary">
              <input type="radio" name="course-policy" checked={policy === 'recreate'} onChange={() => setPolicy('recreate')} className="accent-accent-strong" />
              Volver a crear «{subject.name}» al importar
            </label>
          </fieldset>
        )}

        <div className="flex items-center justify-end gap-2.5 pt-1.5">
          <button type="button" onClick={onCancel} className={secondaryButtonClass}>
            Cancelar
          </button>
          <button type="submit" disabled={saving} className={mode === 'review' ? primaryButtonClass : dangerButtonClass}>
            {mode !== 'review' && <OptionIcon path={ICON_TRASH} />}
            {confirmLabel}
          </button>
        </div>
      </form>
    </Modal>
  )
}
