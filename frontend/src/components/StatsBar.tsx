import type { ListFilter } from '../viewTypes'

// =============================================================================
// StatsBar — métricas de un vistazo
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

const cardClass =
  'group rounded-md border border-border-subtle bg-bg-surface px-4 py-3.5 text-left shadow-sm transition-colors hover:bg-bg-surface-hover'

export function StatsBar({ stats, onSelect }: StatsBarProps) {
  // Evitamos dividir entre 0 cuando aún no hay tareas.
  const progress = stats.total === 0 ? 0 : Math.round((stats.completed / stats.total) * 100)

  const items: Array<{ filter: ListFilter; label: string; value: number; tone: string; note: string }> = [
    { filter: 'pending', label: 'Pendientes', value: stats.pending, tone: 'text-text-primary', note: 'por hacer' },
    { filter: 'today', label: 'Hoy', value: stats.today, tone: 'text-accent-text', note: 'vencen hoy' },
    {
      filter: 'overdue',
      label: 'Vencidas',
      value: stats.overdue,
      tone: stats.overdue > 0 ? 'text-status-danger-text' : 'text-text-muted',
      note: stats.overdue > 0 ? 'requieren atención' : 'ninguna, bien',
    },
  ]

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
      {items.map((item) => (
        <button key={item.filter} type="button" onClick={() => onSelect(item.filter)} className={cardClass} title={`Ver ${item.label.toLowerCase()} en la lista`}>
          <span className="text-overline uppercase tracking-wide text-text-muted">{item.label}</span>
          <span className={`mt-1 block text-stat-value ${item.tone}`}>{item.value}</span>
          <span className="block text-annotation text-text-muted">{item.note}</span>
        </button>
      ))}

      <button type="button" onClick={() => onSelect('completed')} className={cardClass} title="Ver completadas en la lista">
        <span className="text-overline uppercase tracking-wide text-text-muted">Progreso</span>
        <span className="mt-1 flex items-baseline gap-1.5">
          <span className="text-stat-value text-status-success-text">{progress}%</span>
          <span className="text-annotation text-text-muted">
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
          className="mt-2 block h-1.5 rounded-full bg-bg-column overflow-hidden"
        >
          <span className="block h-full rounded-full bg-status-success transition-all duration-500" style={{ width: `${progress}%` }} />
        </span>
      </button>
    </div>
  )
}
