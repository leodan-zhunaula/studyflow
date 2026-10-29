import type { ReactNode } from 'react'
import type { DisplayMode } from '../viewTypes'

// Control segmentado para elegir CÓMO ver las tareas. Las tres opciones van
// juntas en una misma "cápsula" (Gestalt: región común): se leen como un único
// control con tres estados, y la activa resalta con fondo propio.

interface ViewSwitcherProps {
  value: DisplayMode
  onChange: (mode: DisplayMode) => void
}

const OPTIONS: Array<{ mode: DisplayMode; label: string; icon: ReactNode }> = [
  {
    mode: 'board',
    label: 'Tablero',
    icon: <path strokeLinecap="round" strokeLinejoin="round" d="M4 5h4v14H4zM10 5h4v9h-4zM16 5h4v6h-4z" />,
  },
  {
    mode: 'calendar',
    label: 'Calendario',
    icon: <path strokeLinecap="round" strokeLinejoin="round" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />,
  },
  {
    mode: 'list',
    label: 'Lista',
    icon: <path strokeLinecap="round" strokeLinejoin="round" d="M9 6h11M9 12h11M9 18h11M5 6h.01M5 12h.01M5 18h.01" />,
  },
  {
    mode: 'moodle',
    label: 'Moodle',
    icon: <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h5M20 20v-5h-5M5.6 9A8 8 0 0118.4 7.6L20 9M18.4 15A8 8 0 015.6 16.4L4 15" />,
  },
]

export function ViewSwitcher({ value, onChange }: ViewSwitcherProps) {
  return (
    <div role="group" aria-label="Modo de vista" className="glass flex items-center gap-0.5 p-1 rounded-full">
      {OPTIONS.map((opt) => {
        const active = value === opt.mode
        return (
          <button
            key={opt.mode}
            type="button"
            aria-pressed={active}
            aria-label={opt.label}
            onClick={() => onChange(opt.mode)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium transition-all ${
              active
                ? 'bg-gradient-to-r from-blue-600/80 to-cyan-500/80 text-white shadow-md shadow-blue-500/20'
                : 'text-slate-400 hover:text-white hover:bg-white/[0.06]'
            }`}
            title={opt.label}
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              {opt.icon}
            </svg>
            {/* En móvil solo el icono (con title y aria-pressed sigue siendo comprensible). */}
            <span className="hidden sm:inline">{opt.label}</span>
          </button>
        )
      })}
    </div>
  )
}
