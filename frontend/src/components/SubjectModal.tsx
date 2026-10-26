import { useState } from 'react'
import type { Subject } from '../types'
import { SUBJECT_PRESET_COLORS } from '../utils/subjectPresets'

interface SubjectModalProps {
  isOpen: boolean
  onClose: () => void
  subjectToEdit: Subject | null
  onSave: (data: { name: string; color: string }) => Promise<boolean>
}

export function SubjectModal({ isOpen, onClose, subjectToEdit, onSave }: SubjectModalProps) {
  const [name, setName] = useState(subjectToEdit?.name ?? '')
  const [selectedColor, setSelectedColor] = useState(subjectToEdit?.color ?? SUBJECT_PRESET_COLORS[0].pillClass)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  if (!isOpen) return null

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim()) {
      setError('El nombre de la materia o etiqueta es obligatorio.')
      return
    }

    setError('')
    setSaving(true)
    const success = await onSave({ name: name.trim(), color: selectedColor })
    setSaving(false)

    if (success) {
      onClose()
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-md">
      <div className="relative w-full max-w-md rounded-2xl bg-slate-900/90 border border-white/[0.12] p-6 shadow-2xl shadow-blue-950/60 text-slate-100 backdrop-blur-2xl">
        <div className="flex items-center justify-between pb-4 border-b border-white/[0.08]">
          <h3 className="text-lg font-bold text-white tracking-tight flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-cyan-400 shadow-[0_0_8px_rgba(6,182,212,0.8)]" />
            {subjectToEdit ? 'Editar Etiqueta' : 'Nueva Etiqueta / Materia'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06] transition-colors"
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-5">
          {error && (
            <p className="rounded-lg bg-rose-500/15 border border-rose-500/30 px-3 py-2 text-xs text-rose-300">
              {error}
            </p>
          )}

          <div>
            <label htmlFor="subject-name" className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
              Nombre de la etiqueta
            </label>
            <input
              id="subject-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ej.: Redes de Computadoras, Proyecto Tesis..."
              className="w-full rounded-xl bg-white/[0.05] border border-white/10 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-cyan-500/50 focus:border-cyan-400 transition-all"
              autoFocus
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-2">
              Color tecnológico
            </label>
            <div className="grid grid-cols-4 gap-2">
              {SUBJECT_PRESET_COLORS.map((preset) => {
                const isSelected = selectedColor === preset.pillClass
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setSelectedColor(preset.pillClass)}
                    className={`flex items-center gap-2 p-2 rounded-xl border text-xs font-medium transition-all ${
                      isSelected
                        ? 'border-cyan-400 bg-white/[0.12] ring-2 ring-cyan-500/30 text-white'
                        : 'border-white/[0.08] bg-white/[0.03] text-slate-400 hover:bg-white/[0.06] hover:text-slate-200'
                    }`}
                  >
                    <span className={`w-3 h-3 rounded-full ${preset.dotClass} shadow-sm shrink-0`} />
                    <span className="truncate text-[11px]">{preset.label.split(' ')[0]}</span>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Live Preview */}
          <div className="p-3.5 rounded-xl bg-white/[0.02] border border-white/[0.06] flex items-center justify-between">
            <span className="text-xs text-slate-400">Vista previa:</span>
            <span className={`px-2.5 py-1 rounded-full text-xs font-medium shadow-sm ${selectedColor}`}>
              {name.trim() || 'Nombre de ejemplo'}
            </span>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-medium text-slate-300 hover:text-white hover:bg-white/[0.08] transition-colors"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 rounded-xl text-xs font-semibold text-white bg-gradient-to-r from-blue-600 via-sky-600 to-cyan-500 shadow-lg shadow-blue-500/25 hover:brightness-110 active:scale-[0.99] transition-all disabled:opacity-50"
            >
              {saving ? 'Guardando...' : subjectToEdit ? 'Guardar Cambios' : 'Crear Etiqueta'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
