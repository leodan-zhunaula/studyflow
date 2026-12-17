import { useEffect, useRef, useState } from 'react'
import { Icon } from './Icon'
import { Modal } from './Modal'
import { DESCRIPTION_COUNTER_FROM, DESCRIPTION_MAX_LENGTH, DESCRIPTION_TOO_LONG_MESSAGE, descriptionExceedsLimit } from '../utils/taskRules'
import { fieldHelpClass, ghostButtonClass, inputClass, primaryButtonClass } from './ui'

// =============================================================================
// DescriptionField — descripción de tamaño fijo con ventana «Ampliar» (pantallas 04, 33, 54 y 59)
// =============================================================================
// Antes el campo se podía arrastrar para agrandarlo y estiraba la ventana de la tarea. Ahora
// mide SIEMPRE 4 líneas y, si el texto es largo, hace scroll dentro del campo; para escribir
// cómodo está el botón «Ampliar», que abre el mismo texto en una ventana grande (pantalla 59).
//
// El texto NO vive aquí: lo guarda el formulario que usa el campo y llega por `value`; los
// cambios se avisan con `onChange`. Eso es «estado elevado» (state lifting): el dato vive en
// un solo sitio y así el campo y la ventana ampliada nunca se desincronizan. La ventana sí
// tiene su propio borrador para poder cancelar sin tocar el original.
// -----------------------------------------------------------------------------

interface DescriptionFieldProps {
  id: string
  value: string
  onChange: (value: string) => void
  // Título de la tarea: la ventana ampliada lo muestra para saber qué se está editando.
  taskTitle: string
  label?: string
  placeholder?: string
  help?: string
  // Descripción ya guardada de la tarea (`undefined` al crear). Una descripción larga de Moodle SIN tocar no se marca
  // como error (Q-05): el límite de 3 000 solo cuenta si la persona la cambia.
  saved?: string
}

// Contador «N/3000»: aparece al acercarse al límite y se pone en rojo al pasarlo (cambiando el texto).
export function DescriptionCounter({ value, saved, id }: { value: string; saved?: string; id?: string }) {
  const tooLong = descriptionExceedsLimit(value, saved)
  const untouchedLong = value.length > DESCRIPTION_MAX_LENGTH && !tooLong
  if (!tooLong && !untouchedLong && value.length < DESCRIPTION_COUNTER_FROM) return null
  return (
    <p id={id} role={tooLong ? 'alert' : undefined} className={`mt-1 text-badge ${tooLong ? 'text-status-danger-text' : 'text-text-muted'}`}>
      {value.length}/{DESCRIPTION_MAX_LENGTH}
      {tooLong && ` · ${DESCRIPTION_TOO_LONG_MESSAGE}`}
      {untouchedLong && ' · Viene así de Moodle: puedes dejarla como está.'}
    </p>
  )
}

export function DescriptionField({
  id,
  value,
  onChange,
  taskTitle,
  label = 'Descripción',
  placeholder = 'Enlaces, apuntes o pasos...',
  help = 'Tamaño fijo de 4 líneas. Usa «Ampliar» para escribir en grande.',
  saved,
}: DescriptionFieldProps) {
  const [expanded, setExpanded] = useState(false)
  const tooLong = descriptionExceedsLimit(value, saved)

  return (
    <div>
      <div className="mb-1.5 flex items-end justify-between gap-2">
        <label htmlFor={id} className="text-label-small text-text-secondary">
          {label} <span className="text-text-muted">(opcional)</span>
        </label>
        <button
          type="button"
          onClick={() => setExpanded(true)}
          aria-label="Ampliar descripción"
          title="Ampliar"
          className="inline-flex size-8 items-center justify-center rounded-full text-text-secondary transition-colors hover:bg-bg-surface-hover hover:text-text-primary"
        >
          <Icon name="maximize" />
        </button>
      </div>
      <textarea
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        rows={4}
        aria-invalid={tooLong}
        // No se usa `maxLength`: recortaría en silencio lo que se pega. Se avisa con el contador.
        // `resize-none`: sin asa para estirar, así el modal nunca crece. `overflow-y-auto`:
        // un texto largo se desplaza DENTRO del campo.
        className={`${inputClass} resize-none overflow-y-auto`}
      />
      <DescriptionCounter value={value} saved={saved} />
      <p className={fieldHelpClass}>{help}</p>

      {expanded && (
        <DescriptionDialog
          value={value}
          saved={saved}
          taskTitle={taskTitle}
          onCancel={() => setExpanded(false)}
          onDone={(next) => {
            onChange(next)
            setExpanded(false)
          }}
        />
      )}
    </div>
  )
}

// Ventana «Descripción» (pantalla 59). Trabaja sobre un BORRADOR: «Listo» lo devuelve al campo
// y «Cancelar» (o Esc) lo descarta, así que el texto original no se pierde por error.
export function DescriptionDialog({
  value,
  saved,
  taskTitle,
  onCancel,
  onDone,
}: {
  value: string
  saved?: string
  taskTitle: string
  onCancel: () => void
  onDone: (value: string) => void
}) {
  const [draft, setDraft] = useState(value)
  const draftTooLong = descriptionExceedsLimit(draft, saved)
  const area = useRef<HTMLTextAreaElement>(null)

  // El foco entra en el texto, al final de lo escrito: se sigue escribiendo donde se dejó.
  useEffect(() => {
    const el = area.current
    if (!el) return
    el.focus()
    el.setSelectionRange(el.value.length, el.value.length)
  }, [])

  return (
    <Modal title="Descripción" onClose={onCancel} size="wide">
      {/* Figma 59: debajo del título, la tarea que se edita en texto discreto (no en el rótulo de acento). */}
      {taskTitle && <p className="-mt-2 mb-3 truncate text-body-small text-text-secondary">{taskTitle}</p>}
      <textarea
        ref={area}
        aria-label="Descripción de la tarea"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          // Ctrl/⌘ + Enter confirma, como en la mayoría de editores.
          if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
            e.preventDefault()
            if (!draftTooLong) onDone(draft)
          }
        }}
        rows={12}
        aria-invalid={draftTooLong}
        className={`${inputClass} resize-none`}
      />
      <DescriptionCounter value={draft} saved={saved} />
      <p className={fieldHelpClass}>Se guarda junto con la tarea al pulsar «Listo». Ctrl + Enter también confirma.</p>
      <div className="mt-5 flex justify-end gap-2.5">
        <button type="button" onClick={onCancel} className={ghostButtonClass}>
          Cancelar
        </button>
        <button type="button" onClick={() => onDone(draft)} disabled={draftTooLong} className={primaryButtonClass}>
          Listo
        </button>
      </div>
    </Modal>
  )
}
