// =============================================================================
// components/ui.ts — clases compartidas del design system (según Figma)
// =============================================================================
// Tailwind arma el CSS leyendo las clases ESCRITAS COMPLETAS en el código (no
// las que se construyen pegando texto). Por eso aquí cada clase está entera.
// Todas usan tokens (bg-accent-strong, text-text-primary, rounded-full…): no hay
// colores ni medidas sueltas. Medidas de Figma: botones de 34 px en escritorio
// (py-2 + interlineado de 18) y de 44 px en móvil (`min-h-11`).
// -----------------------------------------------------------------------------

const buttonBase =
  'inline-flex items-center justify-center gap-2 min-h-11 md:min-h-0 px-4 py-2 rounded-full transition-colors disabled:opacity-50 disabled:cursor-not-allowed'

// Primary: la acción principal de la vista. Secondary: cancelar y acciones
// neutras. Soft: «Añadir tarea» del sidebar. Ghost: acciones discretas.
// Danger: confirmar un borrado. (Componente Button de Figma.)
export const primaryButtonClass = `${buttonBase} text-button bg-accent-strong text-text-on-accent hover:bg-accent-hover`
export const secondaryButtonClass = `${buttonBase} text-label-small border border-border-subtle text-text-secondary hover:bg-bg-surface-hover`
export const softButtonClass = `${buttonBase} text-button bg-accent-soft text-accent-text hover:bg-bg-surface-hover`
export const ghostButtonClass = `${buttonBase} text-label-small text-text-secondary hover:bg-bg-surface-hover`
export const dangerButtonClass = `${buttonBase} text-button bg-status-danger-strong text-text-on-accent hover:opacity-90`

// Botón redondo con un icono dentro (siempre lleva aria-label). Figma: 28 px
// visibles (6 px de relleno + icono de 16); en móvil, 44 px.
export const iconButtonClass =
  'inline-flex items-center justify-center shrink-0 size-11 md:size-7 rounded-full text-text-secondary hover:bg-bg-surface-hover hover:text-text-primary transition-colors'

// Campos de formulario: radio sm, borde `border/field`, 12 px de relleno lateral
// y 10 px vertical. El anillo de foco lo pone `:focus-visible` (index.css).
// El ANCHO no va en la base a propósito: dos clases de Tailwind que fijan la misma
// propiedad (`w-full` y `w-20`) se pisan según el orden del CSS generado, no del
// atributo class. Por eso cada variante trae SU ancho y no se le añade otro encima.
const fieldBase =
  'min-h-11 md:min-h-0 rounded-sm border border-border-field px-3 py-2.5 text-body text-text-primary placeholder:text-text-muted focus-visible:border-accent-default disabled:text-text-muted disabled:opacity-70'
export const inputClass = `w-full ${fieldBase} bg-bg-input`
// Variante de ancho automático (selectores de una fila de Configuración). Para un
// ancho fijo (p. ej. `w-20`) se usa esta y se añade el ancho.
export const compactFieldClass = `w-auto ${fieldBase} bg-bg-input`
// Campo con un ancho concreto: `fieldClass('w-20')`.
export const fieldClass = (width: string) => `${width} ${fieldBase} bg-bg-input`
// Buscador y selectores de la barra de herramientas: fondo de superficie.
export const surfaceFieldClass = `w-full ${fieldBase} bg-bg-surface`
export const surfaceCompactFieldClass = `w-auto ${fieldBase} bg-bg-surface`
export const fieldErrorClass = 'border-status-danger-strong'

// Etiqueta de un campo («Título», «Materia»): Label/Small en texto secundario,
// no un rótulo en mayúsculas.
export const fieldLabelClass = 'block mb-1.5 text-label-small text-text-secondary'
// Texto de ayuda o de error bajo un campo.
export const fieldHelpClass = 'mt-1.5 text-badge text-text-muted'
export const fieldErrorTextClass = 'mt-1.5 text-badge text-status-danger-text'

// Aviso de error dentro de un formulario.
export const errorBoxClass = 'rounded-sm bg-status-danger-soft px-3 py-2 text-body-small text-status-danger-text'

// Pastillas (badges, Caption/Badge). Se combinan: `${pillClass} ${PILL_TONE.accent}`.
export const pillClass = 'inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-badge whitespace-nowrap'

export const PILL_TONE = {
  neutral: 'bg-bg-surface-hover text-text-secondary',
  accent: 'bg-accent-soft text-accent-text',
  info: 'bg-status-info-soft text-status-info-text',
  warning: 'bg-status-warning-soft text-status-warning-text',
  success: 'bg-status-success-soft text-status-success-text',
  danger: 'bg-status-danger-soft text-status-danger-text',
} as const
