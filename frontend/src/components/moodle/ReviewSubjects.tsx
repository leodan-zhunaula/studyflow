import { useState } from 'react'
import type { DemoNewSubject, DemoSimilarSubject, DemoSubjectNotice } from '../../demo/subjectsReview'
import { SUBJECT_PRESET_COLORS } from '../../utils/subjectPresets'
import { Icon } from '../Icon'
import { inputClass, pillClass, PILL_TONE, primaryButtonClass, secondaryButtonClass } from '../ui'

// =============================================================================
// ReviewSubjects — Moodle › Revisión › Materias (pantalla 25)
// =============================================================================
// Dos tipos de aviso: «materia nueva» (Moodle manda un código de curso sin nombre: la
// persona le pone nombre y color) y «materia parecida» (se parece a una tuya: fusionar o
// mantener separadas). DATOS DE EJEMPLO (demo/subjectsReview.ts): el backend aún no genera
// este tipo de aviso; las acciones solo quitan la tarjeta de la pantalla.
// -----------------------------------------------------------------------------

const MoodleBadge = () => (
  <span className={`${pillClass} ${PILL_TONE.warning}`}>
    <Icon name="cap" className="size-3" /> Moodle
  </span>
)

function NewSubjectCard({ notice, onDone }: { notice: DemoNewSubject; onDone: (message: string) => void }) {
  const [name, setName] = useState(notice.suggestedName)
  const [color, setColor] = useState('amber')
  const trimmed = name.trim()
  const fieldId = `subject-name-${notice.id}`
  return (
    <li className="sf-fade-in rounded-lg border border-border-subtle p-5">
      <div className="flex items-center gap-2">
        <h4 className="text-label-strong text-text-primary">Materia nueva de Moodle</h4>
        <MoodleBadge />
      </div>
      <p className="mt-2 text-body-small text-text-secondary">
        Código del curso: {notice.courseCode} · {notice.tasks} tareas importadas
      </p>
      <form
        className="mt-3 flex flex-wrap items-end gap-3"
        onSubmit={(e) => {
          e.preventDefault()
          if (trimmed) onDone(`Guardaste «${trimmed}».`)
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
        <button type="submit" disabled={!trimmed} className={primaryButtonClass}>
          Guardar nombre
        </button>
      </form>
    </li>
  )
}

function SimilarSubjectCard({ notice, onDone }: { notice: DemoSimilarSubject; onDone: (message: string) => void }) {
  return (
    <li className="sf-fade-in rounded-lg border border-border-subtle p-5">
      <div className="flex items-center gap-2">
        <h4 className="text-label-strong text-text-primary">Materia parecida</h4>
        <MoodleBadge />
      </div>
      <p className="mt-2 text-body-small text-text-secondary">
        «{notice.moodleName}» (Moodle · {notice.courseCode}) se parece en un {notice.similarity} % a tu materia «{notice.existingName}».
      </p>
      <div className="mt-3 flex items-center gap-2 text-body-small text-text-primary">
        <span className={`${pillClass} ${PILL_TONE.neutral} px-3 py-1.5`}>
          <span className="size-2 rounded-full bg-subject-blue-dot" /> {notice.moodleName}
        </span>
        <Icon name="chevronRight" className="size-3.5 text-text-secondary" />
        <span className={`${pillClass} ${PILL_TONE.neutral} px-3 py-1.5`}>
          <span className={`size-2 rounded-full ${notice.existingDot}`} /> {notice.existingName}
        </span>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" onClick={() => onDone(`Fusionaste «${notice.moodleName}» en «${notice.existingName}».`)} className={primaryButtonClass}>
          Fusionar en «{notice.existingName}»
        </button>
        <button type="button" onClick={() => onDone(`Mantuviste separadas «${notice.moodleName}» y «${notice.existingName}».`)} className={secondaryButtonClass}>
          Mantener separadas
        </button>
      </div>
    </li>
  )
}

export function ReviewSubjects({ notices, onResolved }: { notices: DemoSubjectNotice[]; onResolved: (id: string, message: string) => void }) {
  return (
    <>
      <div className="mb-4 flex items-center gap-3 rounded-md bg-bg-surface-hover px-4 py-3 text-body-small text-text-secondary">
        <Icon name="info" />
        <p>Las materias de Moodle llegan con el código del curso. Ponles un nombre una vez: se guarda para las próximas sincronizaciones.</p>
      </div>
      <p className="mb-3 text-badge text-status-info-text">Datos de ejemplo: el backend aún no genera avisos de materias (hito 4, segunda parte).</p>
      {notices.length === 0 ? (
        <p className="py-6 text-center text-body-small text-text-muted">Nada pendiente aquí.</p>
      ) : (
        <ul className="space-y-3">
          {notices.map((n) =>
            n.kind === 'new' ? (
              <NewSubjectCard key={n.id} notice={n} onDone={(m) => onResolved(n.id, m)} />
            ) : (
              <SimilarSubjectCard key={n.id} notice={n} onDone={(m) => onResolved(n.id, m)} />
            ),
          )}
        </ul>
      )}
    </>
  )
}
