import type { ReactNode } from 'react'

// =============================================================================
// Piezas comunes de las pantallas de Configuración (Figma: Setting row, Section title)
// =============================================================================

// La tarjeta blanca de cada sección: título, descripción y contenido.
export function SettingsCard({ id, title, description, children }: { id: string; title: string; description: string; children: ReactNode }) {
  return (
    <section aria-labelledby={`${id}-title`} className="rounded-lg border border-border-subtle bg-bg-surface p-6 shadow-sm">
      <h3 id={`${id}-title`} className="text-modal-title text-text-primary">
        {title}
      </h3>
      <p className="mt-1 text-body-small text-text-secondary">{description}</p>
      <div className="mt-4">{children}</div>
    </section>
  )
}

// Rótulo en mayúsculas que agrupa filas («MOODLE», «PRIORIDAD»).
export function SettingsGroup({ children }: { children: ReactNode }) {
  return <h4 className="mb-2 mt-5 text-overline uppercase text-text-muted first:mt-0">{children}</h4>
}

interface SettingRowProps {
  // Prefijo de ids: el título es `${id}-label` y la descripción `${id}-desc`, para
  // que el control (toggle, select) pueda declararse «nombrado por» ellos.
  id: string
  title: ReactNode
  description?: ReactNode
  // El control (interruptor, selector…) va a la derecha; en móvil, debajo.
  children?: ReactNode
}

export function SettingRow({ id, title, description, children }: SettingRowProps) {
  return (
    <div className="flex flex-col gap-3 border-b border-border-subtle py-4 last:border-b-0 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
      <div className="min-w-0 flex-1">
        <p id={`${id}-label`} className="text-label text-text-primary">
          {title}
        </p>
        {description && (
          <p id={`${id}-desc`} className="mt-0.5 text-body-small text-text-secondary">
            {description}
          </p>
        )}
      </div>
      {children && <div className="shrink-0">{children}</div>}
    </div>
  )
}
