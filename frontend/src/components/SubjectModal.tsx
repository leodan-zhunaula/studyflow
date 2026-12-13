import { useState } from 'react'
import type { ApiResult } from '../api/client'
import type { Subject } from '../types'
import { getSubjectDotClass, SUBJECT_PILL_CLASS, SUBJECT_PRESET_COLORS } from '../utils/subjectPresets'
import { Badge } from './Badge'
import { Modal } from './Modal'
import { errorBoxClass, fieldErrorClass, fieldErrorTextClass, fieldHelpClass, fieldLabelClass, inputClass, primaryButtonClass, secondaryButtonClass } from './ui'

// Panel «Nueva materia» de la pantalla 16 de Figma. App solo monta este
// componente cuando el modal está abierto, así que el estado del formulario
// (nombre, color) empieza limpio cada vez que se abre.
interface SubjectModalProps {
  onClose: () => void
  subjectToEdit: Subject | null
  // Devuelve el Result para mostrar el error del servidor DENTRO del modal.
  onSave: (data: { name: string; color: string }) => Promise<ApiResult<unknown>>
}

export function SubjectModal({ onClose, subjectToEdit, onSave }: SubjectModalProps) {
  const [name, setName] = useState(subjectToEdit?.name ?? '')
  const [selectedColor, setSelectedColor] = useState(subjectToEdit?.color ?? SUBJECT_PRESET_COLORS[0].id)
  // Error que pertenece al campo «Nombre» (nombre repetido, 409): se muestra bajo
  // el campo. Cualquier otro error va en un aviso general arriba.
  const [nameError, setNameError] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  async function handleSubmit(e: React.SubmitEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!name.trim()) {
      setNameError('El nombre de la materia es obligatorio.')
      return
    }

    setError('')
    setNameError('')
    setSaving(true)
    const result = await onSave({ name: name.trim(), color: selectedColor })
    setSaving(false)

    if (result.ok) {
      onClose()
    } else if (result.error.status === 409) {
      setNameError(result.error.message)
    } else {
      setError(result.error.message)
    }
  }

  return (
    <Modal title={subjectToEdit ? 'Editar materia' : 'Nueva materia'} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <p role="alert" className={errorBoxClass}>
            {error}
          </p>
        )}

        <div>
          <label htmlFor="subject-name" className={fieldLabelClass}>
            Nombre
          </label>
          <input
            id="subject-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ej.: Redes de Computadoras, Tesis..."
            className={`${inputClass} ${nameError ? fieldErrorClass : ''}`}
            aria-invalid={nameError !== ''}
            aria-describedby="subject-name-help"
            autoFocus
          />
          {/* Pantalla 16: error bajo el campo; si no hay, la ayuda. */}
          {nameError ? (
            <p id="subject-name-help" role="alert" className={fieldErrorTextClass}>
              {nameError}
            </p>
          ) : (
            <p id="subject-name-help" className={fieldHelpClass}>
              El nombre no distingue mayúsculas. Una tarea puede tener una materia o quedar «Sin materia».
            </p>
          )}
        </div>

        <div>
          <span id="subject-color-label" className={fieldLabelClass}>
            Color
          </span>
          <div role="group" aria-labelledby="subject-color-label" className="flex flex-wrap gap-2">
            {SUBJECT_PRESET_COLORS.map((preset) => {
              const isSelected = selectedColor === preset.id
              return (
                <button
                  key={preset.id}
                  type="button"
                  aria-pressed={isSelected}
                  aria-label={preset.label}
                  title={preset.label}
                  onClick={() => setSelectedColor(preset.id)}
                  className={`flex size-11 md:size-8 items-center justify-center rounded-full text-text-on-accent transition-colors ${getSubjectDotClass(preset.id)}`}
                >
                  {/* Un check en la elegida: no depende solo del color. */}
                  {isSelected && (
                    <svg className="size-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                    </svg>
                  )}
                </button>
              )
            })}
          </div>
        </div>

        {/* Vista previa en vivo: el usuario ve el resultado antes de guardar
            (Nielsen: visibilidad del estado del sistema). */}
        <div className="flex items-center gap-2.5">
          <span className="text-badge text-text-muted">Vista previa</span>
          <Badge className={`min-w-0 gap-1.5 ${SUBJECT_PILL_CLASS}`}>
            <span className={`size-2 rounded-full shrink-0 ${getSubjectDotClass(selectedColor)}`} />
            <span className="truncate">{name.trim() || 'Nombre de ejemplo'}</span>
          </Badge>
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-1.5">
          <button type="button" onClick={onClose} className={secondaryButtonClass}>
            Cancelar
          </button>
          {/* Desactivado mientras no hay nombre (Figma: botón rosa apagado). */}
          <button type="submit" disabled={saving || name.trim() === ''} className={primaryButtonClass}>
            {saving ? 'Guardando...' : subjectToEdit ? 'Guardar cambios' : 'Crear materia'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
