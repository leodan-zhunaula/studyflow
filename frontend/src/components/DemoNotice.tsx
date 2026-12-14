import { Icon } from './Icon'

// Aviso que deja claro que una pantalla usa datos ficticios (CLAUDE.md § 4: un mock debe
// verse como mock). Se muestra en toda pantalla cuya función aún no tiene API.
export function DemoNotice({ children }: { children: string }) {
  return (
    <div role="note" className="flex items-start gap-2.5 rounded-md bg-status-info-soft px-4 py-2.5 text-body-small text-status-info-text">
      <Icon name="info" className="mt-0.5 size-4" />
      <span>
        <strong className="text-label-strong">Datos de ejemplo.</strong> {children}
      </span>
    </div>
  )
}
