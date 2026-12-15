import type { Accent, ResolvedTheme, SpecialTheme, ThemePreference } from '../../theme/theme'
import { SettingsCard, SettingsGroup } from './SettingRow'
import { CardIcon } from './RadioCard'

// =============================================================================
// ThemeSettings — Configuración › Tema (pantalla 15 de Figma)
// =============================================================================
// El tema y el acento se guardan en el navegador (localStorage), no en la API
// (decisión D-05). Los cambios se ven al instante.
// -----------------------------------------------------------------------------

interface ThemeSettingsProps {
  preference: ThemePreference
  accent: Accent
  resolved: ResolvedTheme
  onChangePreference: (preference: ThemePreference) => void
  onChangeAccent: (accent: Accent) => void
  // Tema especial (pantalla 15 › «Tema especial»): mientras hay uno activo, apariencia y acento quedan en pausa.
  special: SpecialTheme
  onChangeSpecial: (special: SpecialTheme) => void
}

const APPEARANCE: Array<{ value: ThemePreference; label: string; icon: string }> = [
  { value: 'light', label: 'Claro', icon: 'M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z' },
  { value: 'dark', label: 'Oscuro', icon: 'M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z' },
  { value: 'system', label: 'Sistema', icon: 'M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z' },
]

const ACCENTS: Array<{ value: Accent; label: string }> = [
  { value: 'red', label: 'Rojo' },
  { value: 'blue', label: 'Azul StudyFlow' },
]

const PREVIEWS: Array<{ theme: ResolvedTheme; accent: Accent; label: string }> = [
  { theme: 'light', accent: 'red', label: 'Rojo · claro' },
  { theme: 'dark', accent: 'red', label: 'Rojo · oscuro' },
  { theme: 'light', accent: 'blue', label: 'Azul · claro' },
  { theme: 'dark', accent: 'blue', label: 'Azul · oscuro' },
]

const SPECIALS: Array<{ value: SpecialTheme; label: string; description: string }> = [
  { value: 'none', label: 'Ninguno', description: 'Solo claro u oscuro, con el color de acento elegido.' },
  { value: 'pinkfloyd', label: 'Pink Floyd', description: 'Prisma y espectro sobre negro, con superficies de vidrio.' },
  { value: 'wholelotta', label: 'Whole Lotta Red', description: 'Negro y rojo sangre, títulos góticos y vidrio tipo Apple.' },
]

// Miniatura de cada tema especial (tarjeta de la pantalla 15).
function SpecialArt({ value }: { value: SpecialTheme }) {
  if (value === 'none') {
    return (
      <div className="h-24 space-y-1.5 bg-bg-column p-4" aria-hidden="true">
        <span className="block h-1.5 w-1/2 rounded-full bg-border-strong" />
        <span className="block h-1.5 w-4/5 rounded-full bg-border-strong" />
        <span className="block h-1.5 w-2/5 rounded-full bg-border-strong" />
      </div>
    )
  }
  if (value === 'pinkfloyd') {
    return (
      <svg className="block h-24 w-full" viewBox="0 0 220 96" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <rect width="220" height="96" fill="#06070c" />
        {['#ee2a24', '#f7941d', '#ffd400', '#4cb648', '#00aeef', '#8e82d9'].map((c, i) => (
          <polygon key={c} points={`118,${54 + i * 0.7} 220,${38 + i * 6.4} 220,${44.4 + i * 6.4} 118,${54.7 + i * 0.7}`} fill={c} />
        ))}
        <polygon points="0,64 92,52 92,53.5 0,65.5" fill="#ffffff" opacity="0.8" />
        <polygon points="108,34 130,72 86,72" fill="#0b0d14" stroke="#cfd3dc" strokeWidth="1.2" />
      </svg>
    )
  }
  return (
    <svg className="block h-24 w-full" viewBox="0 0 220 96" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect width="220" height="96" fill="#050404" />
      <ellipse cx="190" cy="6" rx="110" ry="46" fill="#5a0302" />
      <rect x="20" y="0" width="200" height="3" fill="#e10600" />
      {[[28, 14, 5], [64, 8, 3], [100, 22, 6], [144, 12, 4], [176, 18, 5], [206, 9, 4]].map(([x, h, w]) => (
        <rect key={x} x={x} y="0" width={w} height={h} rx={w / 2} fill="#e10600" />
      ))}
      <text x="20" y="72" fontSize="30" fontWeight="700" fill="#f4efea" fontFamily="'Pirata One', serif">Sf</text>
    </svg>
  )
}

export function ThemeSettings({ preference, accent, resolved, onChangePreference, onChangeAccent, special, onChangeSpecial }: ThemeSettingsProps) {
  // Con un tema especial activo, Apariencia y Color de acento quedan en pausa.
  const paused = special !== 'none'
  return (
    <SettingsCard id="theme" title="Tema" description="Elige la apariencia y el color de acento. Los colores de prioridad y de materia no cambian.">
      <SettingsGroup>Apariencia</SettingsGroup>
      <div role="group" aria-label="Apariencia" className={`inline-flex rounded-full border border-border-subtle bg-bg-column p-0.75 ${paused ? 'opacity-50' : ''}`}>
        {APPEARANCE.map((option) => {
          const active = preference === option.value
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={active}
              disabled={paused}
              onClick={() => onChangePreference(option.value)}
              className={`flex min-h-11 items-center gap-1.5 rounded-full px-3 text-label-small transition-colors md:min-h-0 md:py-1.5 ${
                active ? 'bg-bg-surface text-text-primary shadow-sm' : 'text-text-secondary hover:text-text-primary'
              }`}
            >
              <svg className="size-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d={option.icon} />
              </svg>
              {option.label}
            </button>
          )
        })}
      </div>
      <p className="mt-3 max-w-xl text-body-small text-text-secondary">
        Por defecto sigue a tu sistema operativo ({resolved === 'dark' ? 'ahora oscuro' : 'ahora claro'}). El botón de luna del menú lateral cambia rápido entre claro y oscuro.
      </p>

      <SettingsGroup>Color de acento</SettingsGroup>
      <div role="group" aria-label="Color de acento" className={`flex flex-wrap gap-3 ${paused ? 'opacity-50' : ''}`}>
        {ACCENTS.map((option) => {
          const active = accent === option.value
          return (
            // La tarjeta lleva data-theme + data-accent: así enseña SU color aunque el activo sea el otro.
            <button
              key={option.value}
              type="button"
              aria-pressed={active}
              disabled={paused}
              onClick={() => onChangeAccent(option.value)}
              data-theme={resolved}
              data-accent={option.value}
              className={`flex w-56 items-stretch overflow-hidden rounded-md border-2 bg-bg-surface text-left ${active ? 'border-accent-default' : 'border-border-subtle'}`}
            >
              <span className="w-14 shrink-0 bg-bg-sidebar p-2" aria-hidden="true">
                <span className="block h-1 rounded-full bg-accent-default" />
                <span className="mt-2 block h-1 rounded-full bg-border-strong" />
                <span className="mt-1.5 block h-1 rounded-full bg-border-strong" />
              </span>
              <span className="flex min-w-0 flex-1 items-start justify-between gap-2 p-3">
                <span>
                  <span className="block text-label-strong text-accent-text">{option.label}</span>
                  <span className="mt-2 block h-1 w-20 rounded-full bg-border-strong" aria-hidden="true" />
                </span>
                {active && (
                  <span className="text-accent-text" aria-hidden="true">
                    <CardIcon path="M5 13l4 4L19 7" />
                  </span>
                )}
              </span>
            </button>
          )
        })}
      </div>

      <SettingsGroup>Tema especial</SettingsGroup>
      <div role="radiogroup" aria-label="Tema especial" className="flex flex-wrap gap-3">
        {SPECIALS.map((option) => {
          const active = special === option.value
          return (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => onChangeSpecial(option.value)}
              className={`w-56 overflow-hidden rounded-md border-2 bg-bg-surface text-left transition-colors ${active ? 'border-accent-default' : 'border-border-subtle hover:border-border-strong'}`}
            >
              <SpecialArt value={option.value} />
              <span className="block p-3">
                <span className="flex items-center justify-between">
                  <span className="text-label-strong text-text-primary">{option.label}</span>
                  {active && (
                    <span className="text-accent-text" aria-hidden="true">
                      <CardIcon path="M5 13l4 4L19 7" />
                    </span>
                  )}
                </span>
                <span className="mt-1 block text-body-small text-text-secondary">{option.description}</span>
              </span>
            </button>
          )
        })}
      </div>
      <p className="mt-3 max-w-2xl text-body-small text-text-secondary">
        Un tema especial cambia el fondo, los colores, la tipografía de títulos y las superficies de vidrio de toda la app. Mientras esté activo, Apariencia y Color de acento quedan en pausa.
      </p>

      <SettingsGroup>Vista previa</SettingsGroup>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {PREVIEWS.map((preview) => (
          <div
            key={preview.label}
            data-theme={preview.theme}
            data-accent={preview.accent}
            className="space-y-2 rounded-md border border-border-subtle bg-bg-app p-3"
            role="img"
            aria-label={`Vista previa ${preview.label}`}
          >
            <p className="text-overline uppercase text-text-muted">{preview.label}</p>
            <span className="inline-flex items-center rounded-full bg-accent-strong px-3 py-1.5 text-button text-text-on-accent">+ Nueva tarea</span>
            <span className="flex items-center rounded-full bg-accent-soft px-3 py-1.5 text-button text-accent-text">+ Añadir tarea</span>
            <span className="flex items-center rounded-full bg-accent-soft px-3 py-1.5 text-label-strong text-accent-text">Tareas</span>
            <span className="inline-flex items-center rounded-full bg-priority-high-soft px-2 py-0.5 text-badge text-priority-high-text">Alta</span>
          </div>
        ))}
      </div>
    </SettingsCard>
  )
}
