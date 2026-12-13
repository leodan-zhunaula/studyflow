// =============================================================================
// components/ui.ts — clases compartidas del design system
// =============================================================================
// Tailwind arma el CSS leyendo las clases ESCRITAS COMPLETAS en el código (no
// las que se construyen pegando texto). Por eso aquí cada clase está entera.
// Todas usan tokens (bg-accent-strong, text-text-primary, rounded-full…): no hay
// colores ni medidas sueltas. Objetivo táctil de 44 px en móvil (`min-h-11`) y
// más compacto en escritorio (`md:min-h-10`).
// -----------------------------------------------------------------------------

const buttonBase =
  'inline-flex items-center justify-center gap-2 min-h-11 md:min-h-10 px-5 rounded-full text-button transition-colors disabled:opacity-50 disabled:cursor-not-allowed'

export const primaryButtonClass = `${buttonBase} bg-accent-strong text-text-on-accent hover:bg-accent-hover`
export const secondaryButtonClass = `${buttonBase} border border-border-strong text-text-primary hover:bg-bg-surface-hover`
export const ghostButtonClass = `${buttonBase} text-text-secondary hover:bg-bg-surface-hover`
export const dangerButtonClass = `${buttonBase} bg-status-danger-strong text-text-on-accent hover:opacity-90`

// Botón redondo con un icono dentro (siempre lleva aria-label).
export const iconButtonClass =
  'inline-flex items-center justify-center shrink-0 size-11 md:size-8 rounded-full text-text-secondary hover:bg-bg-surface-hover hover:text-text-primary transition-colors'

export const inputClass =
  'w-full min-h-11 md:min-h-10 rounded-sm border border-border-field bg-bg-input px-3 py-2 text-body text-text-primary placeholder:text-text-muted disabled:opacity-60'

// Etiqueta pequeña sobre un campo («Título», «Materia»…).
export const fieldLabelClass = 'block mb-1.5 text-overline uppercase tracking-wide text-text-muted'

// Aviso de error dentro de un formulario.
export const errorBoxClass = 'rounded-sm bg-status-danger-soft px-3 py-2 text-body-small text-status-danger-text'

// Pastillas (badges). Se combinan: `${pillClass} ${PILL_TONE.accent}`.
export const pillClass = 'inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-badge whitespace-nowrap'

export const PILL_TONE = {
  neutral: 'bg-bg-column text-text-secondary',
  accent: 'bg-accent-soft text-accent-text',
  info: 'bg-status-info-soft text-status-info-text',
  warning: 'bg-status-warning-soft text-status-warning-text',
  success: 'bg-status-success-soft text-status-success-text',
  danger: 'bg-status-danger-soft text-status-danger-text',
} as const
