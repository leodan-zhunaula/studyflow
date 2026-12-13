import type { Priority } from '../types'

// Etiqueta y colores de cada prioridad, como en Figma: Alta = rojo (priority/high),
// Media = ámbar, Baja = azul. El borde de la casilla (`checkClass`) y la insignia
// (`badgeClass`) usan el mismo color. (Clases completas: ver components/ui.ts.)
export const PRIORITY_CONFIG: Record<Priority, { label: string; badgeClass: string; dotClass: string; checkClass: string }> = {
  high: {
    label: 'Alta',
    badgeClass: 'bg-priority-high-soft text-priority-high-text',
    dotClass: 'bg-priority-high',
    checkClass: 'border-priority-high',
  },
  medium: {
    label: 'Media',
    badgeClass: 'bg-status-warning-soft text-status-warning-text',
    dotClass: 'bg-status-warning',
    checkClass: 'border-status-warning',
  },
  low: {
    label: 'Baja',
    badgeClass: 'bg-status-info-soft text-status-info-text',
    dotClass: 'bg-status-info',
    checkClass: 'border-status-info',
  },
}
