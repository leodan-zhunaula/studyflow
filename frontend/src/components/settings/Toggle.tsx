// =============================================================================
// Toggle — interruptor (componente «Toggle» de Figma)
// =============================================================================
// Es un <button role="switch">: el teclado lo activa con Espacio o Intro y los
// lectores de pantalla anuncian «activado/desactivado» por `aria-checked`. No se
// distingue solo por color: la bolita también cambia de lado.
// Medidas con tokens: pista de 48 × 24 px, bolita de 20 px y 2 px de margen. La pista
// apagada usa `border/field` (3:1 contra la superficie, WCAG 1.4.11): con `border/strong`
// el interruptor apagado casi no se vería.
// -----------------------------------------------------------------------------

interface ToggleProps {
  checked: boolean
  onChange: (checked: boolean) => void
  // Id del elemento que lo nombra (el título de la fila), para el lector de pantalla.
  labelledBy: string
  describedBy?: string
  disabled?: boolean
}

export function Toggle({ checked, onChange, labelledBy, describedBy, disabled = false }: ToggleProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      // El botón mide 44 px de alto en móvil (objetivo táctil); la pista, 24.
      className="inline-flex min-h-11 shrink-0 items-center rounded-full disabled:cursor-not-allowed disabled:opacity-50 md:min-h-0"
    >
      <span className={`flex h-6 w-12 items-center rounded-full p-0.5 transition-colors ${checked ? 'bg-accent-strong' : 'bg-border-field'}`}>
        <span className={`size-5 rounded-full bg-text-on-accent shadow-sm transition-transform ${checked ? 'translate-x-6' : 'translate-x-0'}`} />
      </span>
    </button>
  )
}
