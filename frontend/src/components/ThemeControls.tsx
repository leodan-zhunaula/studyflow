import type { Accent, ThemePreference } from '../theme/theme'

// =============================================================================
// ThemeControls — apariencia (Sistema / Claro / Oscuro) y color de acento
// =============================================================================
// Es un componente «controlado» (ver CalendarView): no guarda nada, recibe la
// elección actual por props y AVISA con onChange…; el hook useTheme (en App) es
// quien la guarda y la aplica. Por defecto la apariencia es «Sistema».
// -----------------------------------------------------------------------------

interface ThemeControlsProps {
  preference: ThemePreference
  accent: Accent
  onChangePreference: (preference: ThemePreference) => void
  onChangeAccent: (accent: Accent) => void
}

const APPEARANCE_OPTIONS: Array<{ value: ThemePreference; label: string; icon: string }> = [
  { value: 'system', label: 'Sistema', icon: 'M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z' },
  { value: 'light', label: 'Claro', icon: 'M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z' },
  { value: 'dark', label: 'Oscuro', icon: 'M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z' },
]

const ACCENT_OPTIONS: Array<{ value: Accent; label: string; swatchClass: string }> = [
  // Muestras fijas: cada una enseña SU color aunque el acento activo sea el otro,
  // por eso usan los valores de marca y no `accent-*` (que cambia con el tema).
  { value: 'red', label: 'Rojo', swatchClass: 'bg-priority-high' },
  { value: 'blue', label: 'Azul', swatchClass: 'bg-status-info' },
]

export function ThemeControls({ preference, accent, onChangePreference, onChangeAccent }: ThemeControlsProps) {
  return (
    <div className="space-y-3">
      <div role="group" aria-label="Apariencia" className="grid grid-cols-3 gap-1 p-1 rounded-full bg-bg-column">
        {APPEARANCE_OPTIONS.map((option) => {
          const active = preference === option.value
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={active}
              onClick={() => onChangePreference(option.value)}
              title={option.label}
              className={`flex items-center justify-center gap-1.5 min-h-11 md:min-h-8 rounded-full text-label-small transition-colors ${
                active ? 'bg-bg-surface text-text-primary shadow-sm' : 'text-text-secondary hover:text-text-primary'
              }`}
            >
              <svg className="size-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d={option.icon} />
              </svg>
              <span>{option.label}</span>
            </button>
          )
        })}
      </div>

      <div role="group" aria-label="Color de acento" className="flex items-center gap-2">
        <span className="text-annotation text-text-muted">Acento</span>
        {ACCENT_OPTIONS.map((option) => {
          const active = accent === option.value
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={active}
              aria-label={option.label}
              title={option.label}
              onClick={() => onChangeAccent(option.value)}
              className={`inline-flex items-center justify-center size-11 md:size-8 rounded-full border-2 transition-colors ${
                active ? 'border-text-primary' : 'border-transparent hover:bg-bg-surface-hover'
              }`}
            >
              <span className={`size-4 rounded-full ${option.swatchClass}`} />
            </button>
          )
        })}
      </div>
    </div>
  )
}
