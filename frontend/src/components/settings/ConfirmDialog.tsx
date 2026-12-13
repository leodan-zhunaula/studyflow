import { useState } from 'react'
import { Modal } from '../Modal'
import { dangerButtonClass, errorBoxClass, secondaryButtonClass } from '../ui'

// =============================================================================
// ConfirmDialog — confirmar una acción destructiva (Confirm dialog de Figma)
// =============================================================================
// Las acciones destructivas siempre piden confirmación (DESIGN_SYSTEM § 4). El
// botón peligroso nombra la acción («Desconectar»), no un genérico «Aceptar».
// `onConfirm` devuelve el mensaje de error o '' si salió bien: así el diálogo
// sigue abierto y explica qué falló.
// -----------------------------------------------------------------------------

interface ConfirmDialogProps {
  title: string
  message: string
  confirmLabel: string
  onCancel: () => void
  onConfirm: () => Promise<string>
}

export function ConfirmDialog({ title, message, confirmLabel, onCancel, onConfirm }: ConfirmDialogProps) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function confirm() {
    setBusy(true)
    setError('')
    const message = await onConfirm()
    setBusy(false)
    if (message) setError(message)
  }

  return (
    <Modal title={title} onClose={onCancel}>
      <p className="text-body text-text-secondary">{message}</p>
      {error && (
        <p role="alert" className={`mt-3 ${errorBoxClass}`}>
          {error}
        </p>
      )}
      <div className="mt-5 flex items-center justify-end gap-2.5">
        <button type="button" onClick={onCancel} className={secondaryButtonClass}>
          Cancelar
        </button>
        <button type="button" onClick={confirm} disabled={busy} className={dangerButtonClass}>
          {busy ? 'Un momento...' : confirmLabel}
        </button>
      </div>
    </Modal>
  )
}
