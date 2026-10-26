import type { ListFilter } from '../viewTypes'

// =============================================================================
// StatsBar — métricas de un vistazo (inspirado en las cifras de genesis.live)
// =============================================================================
// Cada métrica es también un ATAJO: al pulsarla se abre la Lista con ese
// filtro. Así el usuario ve el estado (Nielsen: visibilidad del estado del
// sistema) y puede actuar sobre él con un clic (flexibilidad y eficiencia).
// -----------------------------------------------------------------------------

export interface TaskStats {
  pending: number
  today: number
  overdue: number
  completed: number
  total: number
}

interface StatsBarProps {
  stats: TaskStats
  onSelect: (filter: ListFilter) => void
}

export function StatsBar({ stats, onSelect }: StatsBarProps) {
  // Evitamos dividir entre 0 cuando aún no hay tareas.
  const progress = stats.total === 0 ? 0 : Math.round((stats.completed / stats.total) * 100)

  const items: Array<{ filter: ListFilter; label: string; value: number; tone: string; note: string }> = [
    { filter: 'pending', label: 'Pendientes', value: stats.pending, tone: 'text-white', note: 'por hacer' },
    { filter: 'today', label: 'Hoy', value: stats.today, tone: 'text-cyan-300', note: 'vencen hoy' },
    {
      filter: 'overdue',
      label: 'Vencidas',
      value: stats.overdue,
      tone: stats.overdue > 0 ? 'text-rose-300' : 'text-slate-500',
      note: stats.overdue > 0 ? 'requieren atención' : 'ninguna, bien',
    },
  ]

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
      {items.map((item) => (
        <button
          key={item.filter}
          type="button"
          onClick={() => onSelect(item.filter)}
          className="glass group rounded-2xl px-4 py-3.5 text-left hover:bg-white/[0.06] hover:border-white/15 transition-all"
          title={`Ver ${item.label.toLowerCase()} en la lista`}
        >
          <span className="label-mono text-slate-500 group-hover:text-slate-300 transition-colors">{item.label}</span>
          <span className={`mt-1 block text-3xl font-semibold tracking-[-0.04em] ${item.tone}`}>{item.value}</span>
          <span className="block text-[11px] text-slate-500">{item.note}</span>
        </button>
      ))}

      <button
        type="button"
        onClick={() => onSelect('completed')}
        className="glass group rounded-2xl px-4 py-3.5 text-left hover:bg-white/[0.06] hover:border-white/15 transition-all"
        title="Ver completadas en la lista"
      >
        <span className="label-mono text-slate-500 group-hover:text-slate-300 transition-colors">Progreso</span>
        <span className="mt-1 flex items-baseline gap-1.5">
          <span className="text-3xl font-semibold tracking-[-0.04em] text-emerald-300">{progress}%</span>
          <span className="font-mono text-[11px] text-slate-500">
            {stats.completed}/{stats.total}
          </span>
        </span>
        {/* role="progressbar" + aria-valuenow: los lectores de pantalla leen el porcentaje. */}
        <span
          role="progressbar"
          aria-valuenow={progress}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Tareas completadas"
          className="mt-2 block h-1.5 rounded-full bg-white/[0.06] overflow-hidden"
        >
          <span
            className="block h-full rounded-full bg-gradient-to-r from-cyan-500 to-emerald-400 transition-all duration-500"
            style={{ width: `${progress}%` }}
          />
        </span>
      </button>
    </div>
  )
}
