import type { Priority } from '../types'

// Etiqueta y colores de cada prioridad. Los usan la tarjeta (TaskItem), la
// ventana de detalle (TaskDetailModal) y el formulario, para que se vean
// idénticas en todas partes. Alta usa los tokens `priority/high`; Media, el tono
// de aviso; Baja, los neutros. (Clases completas: ver components/ui.ts.)
export const PRIORITY_CONFIG: Record<Priority, { label: string; badgeClass: string; dotClass: string; activeClass: string }> = {
  high: {
    label: 'Alta',
    badgeClass: 'bg-priority-high-soft text-priority-high-text',
    dotClass: 'bg-priority-high',
    activeClass: 'bg-priority-high-soft text-priority-high-text',
  },
  medium: {
    label: 'Media',
    badgeClass: 'bg-status-warning-soft text-status-warning-text',
    dotClass: 'bg-status-warning',
    activeClass: 'bg-status-warning-soft text-status-warning-text',
  },
  low: {
    label: 'Baja',
    badgeClass: 'bg-bg-column text-text-secondary',
    dotClass: 'bg-text-muted',
    activeClass: 'bg-bg-column text-text-primary',
  },
}
