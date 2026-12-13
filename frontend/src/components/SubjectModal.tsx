import { useState } from 'react'
import type { ApiResult } from '../api/client'
import type { Subject } from '../types'
import { getSubjectPillClass, SUBJECT_PRESET_COLORS } from '../utils/subjectPresets'
import { Modal } from './Modal'
import { Badge } from './Badge'
import { errorBoxClass, fieldLabelClass, ghostButtonClass, inputClass, primaryButtonClass } from './ui'

// Ahora App solo monta este componente cuando el modal está abierto, así que
// el estado del formulario (nombre, color) empieza limpio cada vez que se abre.
interface SubjectModalProps {
  onClose: () => void
  subjectToEdit: Subject | null
  // Devuelve el Result para mostrar el error del servidor DENTRO del modal.
  onSave: (data: { name: string; color: string }) => Promise<ApiResult<unknown>>
}

export function SubjectModal({ onClose, subjectToEdit, onSave }: SubjectModalProps) {
  const [name, setName] = useState(subjectToEdit?.name ?? '')
  const [selectedColor, setSelectedColor] = useState(subjectToEdit?.color ?? SUBJECT_PRESET_COLORS[0].id)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  async function handleSubmit(e: React.SubmitEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!name.trim()) {
      setError('El nombre de la materia es obligatorio.')
      return
    }

    setError('')
    setSaving(true)
    const result = await onSave({ name: name.trim(), color: selectedColor })
    setSaving(false)

    if (result.ok) {
      onClose()
    } else {
      setError(result.error.message)
    }
  }

  return (
    <Modal
      eyebrow={subjectToEdit ? 'Editar materia' : 'Nueva materia'}
      title={subjectToEdit ? subjectToEdit.name : 'Organiza por asignatura'}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-5">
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
            className={inputClass}
            aria-describedby="subject-name-help"
            autoFocus
          />
          {/* Pantalla 16: las tareas no están obligadas a tener materia. */}
          <p id="subject-name-help" className="mt-1.5 text-annotation text-text-muted">
            El nombre no distingue mayúsculas. Una tarea puede tener una materia o quedar «Sin materia».
          </p>
        </div>

        <div>
          <span id="subject-color-label" className={fieldLabelClass}>
            Color
          </span>
          <div role="group" aria-labelledby="subject-color-label" className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {SUBJECT_PRESET_COLORS.map((preset) => {
              const isSelected = selectedColor === preset.id
              return (
                <button
                  key={preset.id}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => setSelectedColor(preset.id)}
                  className={`flex items-center gap-2 min-h-11 md:min-h-10 px-3 rounded-full border text-label-small transition-colors ${
                    isSelected
                      ? 'border-accent-default bg-accent-soft text-text-primary'
                      : 'border-border-strong text-text-secondary hover:bg-bg-surface-hover'
                  }`}
                >
                  <span className={`size-2.5 rounded-full ${preset.dotClass} shrink-0`} />
                  <span className="truncate">{preset.label.split(' ')[0]}</span>
                </button>
              )
            })}
          </div>
        </div>

        {/* Vista previa en vivo: el usuario ve el resultado antes de guardar
            (Nielsen: visibilidad del estado del sistema). */}
        <div className="px-4 py-3 rounded-md bg-bg-column flex items-center justify-between gap-3">
          <span className="text-overline uppercase tracking-wide text-text-muted">Vista previa</span>
          <Badge className={`min-w-0 ${getSubjectPillClass(selectedColor)}`}>
            <span className="truncate">{name.trim() || 'Nombre de ejemplo'}</span>
          </Badge>
        </div>

        <div className="pt-4 flex items-center justify-end gap-2 border-t border-border-subtle">
          <button type="button" onClick={onClose} className={ghostButtonClass}>
            Cancelar
          </button>
          <button type="submit" disabled={saving} className={primaryButtonClass}>
            {saving ? 'Guardando...' : subjectToEdit ? 'Guardar cambios' : 'Crear materia'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
