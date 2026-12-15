import { useState } from 'react'
import type { ReviewAction, ReviewItem } from '../../api/review'
import type { Subject } from '../../types'
import { SUBJECT_PRESET_COLORS, getSubjectDotClass } from '../../utils/subjectPresets'
import { Icon } from '../Icon'
import { inputClass, pillClass, PILL_TONE, primaryButtonClass, secondaryButtonClass } from '../ui'

// =============================================================================
// ReviewSubjects — Moodle › Revisión › Materias (pantalla 25) — DATOS REALES
// =============================================================================
// Dos clases de aviso `subject` (contrato § 2.6):
//   · «Materia nueva de Moodle»: llegó con un código de curso como nombre («03110107_0311714»).
//     Se le pone nombre (acción `rename`) y, si se quiere, color (con `PUT /subjects/:id`).
//   · «Materia parecida»: se parece ≥ 80 % a una tuya (`similarSubjectId` + `similarity`):
//     Fusionar (`merge`, mueve las tareas y guarda la regla del curso) o Mantener separadas.
// Las tarjetas no llaman a la API: reciben `onResolve` y devuelven el texto de error.
// -----------------------------------------------------------------------------

interface CardProps {
  item: ReviewItem
  subject: Subject | undefined
  similar: Subject | undefined
  busy: boolean
  onResolve: (action: ReviewAction) => Promise<string>
  onSetColor: (subjectId: string, color: string) => Promise<string>
}

const MoodleBadge = () => (
  <span className={`${pillClass} ${PILL_TONE.warning}`}>
    <Icon name="cap" className="size-3" /> Moodle
  </span>
)

function ErrorText({ text }: { text: string }) {
  return text ? (
    <p role="alert" className="mt-3 rounded-sm bg-status-danger-soft px-3 py-2 text-body-small text-status-danger-text">
      {text}
    </p>
  ) : null
}

function NewSubjectCard({ item, subject, busy, onResolve, onSetColor }: CardProps) {
  const [name, setName] = useState(subject?.name ?? '')
  const [color, setColor] = useState(subject?.color ?? 'blue')
  const [error, setError] = useState('')
  const trimmed = name.trim()
  const count = item.importedTaskCount ?? 0
  const fieldId = `subject-name-${item.id}`

  async function submit() {
    if (!trimmed) return
    // El color primero: si el nombre falla (409) no queda a medias el aviso resuelto.
    if (subject && color !== subject.color) {
      const colorError = await onSetColor(subject.id, color)
      if (colorError) return setError(colorError)
    }
    setError(await onResolve({ action: 'rename', name: trimmed }))
  }

  return (
    <li className="sf-fade-in rounded-lg border border-border-subtle p-5">
      <div className="flex items-center gap-2">
        <h4 className="text-label-strong text-text-primary">Materia nueva de Moodle</h4>
        <MoodleBadge />
      </div>
      <p className="mt-2 text-body-small text-text-secondary">
        Código del curso: {item.courseCode ?? '—'} · {count} {count === 1 ? 'tarea importada' : 'tareas importadas'}
      </p>
      <form
        className="mt-3 flex flex-wrap items-end gap-3"
        onSubmit={(e) => {
          e.preventDefault()
          void submit()
        }}
      >
        <div className="min-w-60 flex-1">
          <label htmlFor={fieldId} className="mb-1.5 block text-label-small text-text-secondary">Nombre de la materia</label>
          <input id={fieldId} value={name} onChange={(e) => setName(e.target.value)} maxLength={80} aria-invalid={!trimmed} className={inputClass} />
          {!trimmed && <p className="mt-1.5 text-badge text-status-danger-text">Escribe un nombre para la materia.</p>}
        </div>
        <div role="radiogroup" aria-label="Color de la materia" className="flex items-center gap-2 pb-1">
          {SUBJECT_PRESET_COLORS.slice(0, 5).map((preset) => (
            <button
              key={preset.id}
              type="button"
              role="radio"
              aria-checked={color === preset.id}
              aria-label={preset.label}
              onClick={() => setColor(preset.id)}
              className={`flex size-8 items-center justify-center rounded-full text-text-on-accent transition-transform hover:scale-105 ${preset.dotClass}`}
            >
              {color === preset.id && <Icon name="check" className="size-4" />}
            </button>
          ))}
        </div>
        <button type="submit" disabled={!trimmed || busy} className={primaryButtonClass}>
          Guardar nombre
        </button>
      </form>
      <ErrorText text={error} />
    </li>
  )
}

function SimilarSubjectCard({ item, subject, similar, busy, onResolve }: CardProps) {
  const [error, setError] = useState('')
  const moodleName = subject?.name ?? 'Materia de Moodle'
  const existingName = similar?.name ?? 'tu materia'

  async function run(action: ReviewAction) {
    setError(await onResolve(action))
  }

  return (
    <li className="sf-fade-in rounded-lg border border-border-subtle p-5">
      <div className="flex items-center gap-2">
        <h4 className="text-label-strong text-text-primary">Materia parecida</h4>
        <MoodleBadge />
      </div>
      <p className="mt-2 text-body-small text-text-secondary">
        «{moodleName}» (Moodle{item.courseCode ? ` · ${item.courseCode}` : ''}) se parece{item.similarity !== null ? ` en un ${item.similarity} %` : ''} a tu materia «{existingName}».
      </p>
      <div className="mt-3 flex items-center gap-2 text-body-small text-text-primary">
        <span className={`${pillClass} ${PILL_TONE.neutral} px-3 py-1.5`}>
          <span className={`size-2 rounded-full ${subject ? getSubjectDotClass(subject.color) : 'bg-text-muted'}`} /> {moodleName}
        </span>
        <Icon name="chevronRight" className="size-3.5 text-text-secondary" />
        <span className={`${pillClass} ${PILL_TONE.neutral} px-3 py-1.5`}>
          <span className={`size-2 rounded-full ${similar ? getSubjectDotClass(similar.color) : 'bg-text-muted'}`} /> {existingName}
        </span>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" disabled={busy || !item.similarSubjectId} onClick={() => item.similarSubjectId && void run({ action: 'merge', intoSubjectId: item.similarSubjectId })} className={primaryButtonClass}>
          Fusionar en «{existingName}»
        </button>
        <button type="button" disabled={busy} onClick={() => void run({ action: 'keepSeparate' })} className={secondaryButtonClass}>
          Mantener separadas
        </button>
      </div>
      <ErrorText text={error} />
    </li>
  )
}

export function ReviewSubjects({
  items,
  subjects,
  busyId,
  onResolve,
  onSetColor,
}: {
  items: ReviewItem[]
  subjects: Subject[]
  busyId: string | null
  onResolve: (item: ReviewItem, action: ReviewAction) => Promise<string>
  onSetColor: (subjectId: string, color: string) => Promise<string>
}) {
  return (
    <>
      <div className="mb-4 flex items-center gap-3 rounded-md bg-bg-surface-hover px-4 py-3 text-body-small text-text-secondary">
        <Icon name="info" />
        <p>Las materias de Moodle llegan con el código del curso. Ponles un nombre una vez: se guarda para las próximas sincronizaciones.</p>
      </div>
      {items.length === 0 ? (
        <p className="py-6 text-center text-body-small text-text-muted">Nada pendiente aquí.</p>
      ) : (
        <ul className="space-y-3">
          {items.map((item) => {
            const props: CardProps = {
              item,
              subject: subjects.find((s) => s.id === item.subjectId),
              similar: subjects.find((s) => s.id === item.similarSubjectId),
              busy: busyId === item.id,
              onResolve: (action) => onResolve(item, action),
              onSetColor,
            }
            // Con materia parecida: fusionar o separar; si no, ponerle nombre.
            return item.similarSubjectId ? <SimilarSubjectCard key={item.id} {...props} /> : <NewSubjectCard key={item.id} {...props} />
          })}
        </ul>
      )}
    </>
  )
}
