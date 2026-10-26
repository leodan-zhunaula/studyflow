import { useState } from 'react'
import type { ApiResult } from '../api/client'
import type { Subject } from '../types'
import { getSubjectPillClass, SUBJECT_PRESET_COLORS } from '../utils/subjectPresets'
import { Modal } from './Modal'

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
          <p role="alert" className="rounded-xl bg-rose-500/15 border border-rose-500/30 px-3 py-2 text-xs text-rose-300">
            {error}
          </p>
        )}

        <div>
          <label htmlFor="subject-name" className="label-mono text-slate-400 block mb-1.5">
            Nombre
          </label>
          <input
            id="subject-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ej.: Redes de Computadoras, Tesis..."
            className="w-full rounded-xl bg-white/[0.04] border border-white/10 px-3 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-cyan-500/40 focus:border-cyan-400/60 transition-all"
            autoFocus
          />
        </div>

        <div>
          <span id="subject-color-label" className="label-mono text-slate-400 block mb-2">
            Color
          </span>
          <div role="group" aria-labelledby="subject-color-label" className="grid grid-cols-4 gap-2">
            {SUBJECT_PRESET_COLORS.map((preset) => {
              const isSelected = selectedColor === preset.id
              return (
                <button
                  key={preset.id}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => setSelectedColor(preset.id)}
                  className={`flex items-center gap-2 px-2.5 py-2 rounded-full border text-xs transition-all ${
                    isSelected
                      ? 'border-cyan-400/60 bg-white/[0.08] text-white'
                      : 'border-white/[0.08] text-slate-400 hover:bg-white/[0.05] hover:text-slate-200'
                  }`}
                >
                  <span className={`w-2.5 h-2.5 rounded-full ${preset.dotClass} shrink-0`} />
                  <span className="truncate">{preset.label.split(' ')[0]}</span>
                </button>
              )
            })}
          </div>
        </div>

        {/* Vista previa en vivo: el usuario ve el resultado antes de guardar
            (Nielsen: visibilidad del estado del sistema). */}
        <div className="px-4 py-3 rounded-2xl bg-white/[0.02] border border-white/[0.06] flex items-center justify-between">
          <span className="label-mono text-slate-500">Vista previa</span>
          <span className={`px-2.5 py-1 rounded-full text-xs font-medium ${getSubjectPillClass(selectedColor)}`}>
            {name.trim() || 'Nombre de ejemplo'}
          </span>
        </div>

        <div className="pt-2 flex items-center justify-end gap-2 border-t border-white/[0.06]">
          <button
            type="button"
            onClick={onClose}
            className="mt-3 px-4 py-2 rounded-full text-sm text-slate-400 hover:text-white hover:bg-white/[0.06] transition-colors"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={saving}
            className="mt-3 px-5 py-2 rounded-full text-sm font-semibold text-white bg-gradient-to-r from-blue-600 via-sky-600 to-cyan-500 shadow-lg shadow-blue-500/25 hover:brightness-110 active:scale-[0.98] transition-all disabled:opacity-50 border border-white/15"
          >
            {saving ? 'Guardando...' : subjectToEdit ? 'Guardar cambios' : 'Crear materia'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
