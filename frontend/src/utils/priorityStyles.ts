import type { Priority } from '../types'

// Etiqueta y colores de cada prioridad. Los usan la tarjeta (TaskItem) y la
// ventana de detalle (TaskDetailModal), para que se vean idénticas en ambas.
export const PRIORITY_CONFIG: Record<Priority, { label: string; badgeClass: string; dotClass: string }> = {
  high: {
    label: 'Alta',
    badgeClass: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
    dotClass: 'bg-rose-400 shadow-[0_0_6px_rgba(244,63,94,0.6)]',
  },
  medium: {
    label: 'Media',
    badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    dotClass: 'bg-amber-400 shadow-[0_0_6px_rgba(245,158,11,0.6)]',
  },
  low: {
    label: 'Baja',
    badgeClass: 'bg-slate-500/15 text-slate-300 border-slate-500/30',
    dotClass: 'bg-slate-400',
  },
}
