// =============================================================================
// Skeleton — esqueletos de carga (pantalla 50) y estado de error con reintento
// =============================================================================
// Un «esqueleto» es la silueta de lo que va a aparecer. Mientras llegan los datos
// se ve esa forma con un brillo que la recorre (clase `.skeleton`, en index.css)
// en lugar de un círculo girando: la pantalla no «salta» cuando llegan y la
// persona ve que algo está cargando. Para los lectores de pantalla, el contenedor
// lleva `role="status"` y un texto oculto «Cargando…» (aria-busy avisa del estado).
// -----------------------------------------------------------------------------

import type { ReactNode } from 'react'
import { Icon } from './Icon'
import { secondaryButtonClass } from './ui'

function Bar({ className = '' }: { className?: string }) {
  return <span className={`skeleton block rounded-full ${className}`} />
}

function SkeletonRegion({ label, children, className = '' }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div role="status" aria-busy="true" aria-live="polite" className={className}>
      <span className="sr-only">{label}</span>
      <div aria-hidden="true">{children}</div>
    </div>
  )
}

// Una fila de la lista de tareas: círculo + título + tres pastillas (pantalla 50).
function RowSkeleton({ fading }: { fading?: boolean }) {
  return (
    <div className={`flex items-start gap-3 rounded-lg border border-border-subtle bg-bg-surface p-4 ${fading ? 'opacity-60' : ''}`}>
      <span className="skeleton mt-0.5 size-5 rounded-full" />
      <div className="flex-1 space-y-2.5">
        <Bar className="h-3 w-1/3" />
        <div className="flex gap-2">
          <Bar className="h-5 w-16" />
          <Bar className="h-5 w-12" />
          <Bar className="h-5 w-20" />
        </div>
      </div>
    </div>
  )
}

export function TaskListSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <SkeletonRegion label="Cargando tus tareas…" className="space-y-2 max-w-none">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="mb-2">
          <RowSkeleton fading={i >= 3} />
        </div>
      ))}
    </SkeletonRegion>
  )
}

export function BoardSkeleton() {
  return (
    <SkeletonRegion label="Cargando el tablero…">
      <div className="flex gap-3 overflow-hidden">
        {[3, 2, 3, 1].map((cards, col) => (
          <div key={col} className="w-75 shrink-0 rounded-xl bg-bg-column p-3 space-y-2">
            <div className="flex items-center gap-2 pb-2">
              <span className="skeleton size-2 rounded-full" />
              <Bar className="h-3 w-24" />
            </div>
            {Array.from({ length: cards }, (_, i) => (
              <div key={i} className="rounded-lg border border-border-subtle bg-bg-surface p-3 space-y-2.5">
                <Bar className="h-3 w-4/5" />
                <Bar className="h-3 w-3/5" />
                <div className="flex gap-2">
                  <Bar className="h-5 w-14" />
                  <Bar className="h-5 w-16" />
                </div>
              </div>
            ))}
          </div>
        ))}
      </div>
    </SkeletonRegion>
  )
}

export function CalendarSkeleton() {
  return (
    <SkeletonRegion label="Cargando el calendario…">
      <div className="grid grid-cols-7 gap-px rounded-lg overflow-hidden border border-border-subtle">
        {Array.from({ length: 35 }, (_, i) => (
          <div key={i} className="bg-bg-surface h-20 p-2">
            <Bar className="h-3 w-5" />
          </div>
        ))}
      </div>
    </SkeletonRegion>
  )
}

export function CardsSkeleton({ cards = 3 }: { cards?: number }) {
  return (
    <SkeletonRegion label="Cargando…" className="space-y-3">
      {Array.from({ length: cards }, (_, i) => (
        <div key={i} className="mb-3 rounded-lg border border-border-subtle bg-bg-surface p-5 space-y-3">
          <Bar className="h-3 w-1/4" />
          <Bar className="h-3 w-3/4" />
          <Bar className="h-3 w-1/2" />
        </div>
      ))}
    </SkeletonRegion>
  )
}

export function DashboardSkeleton() {
  return (
    <SkeletonRegion label="Cargando el inicio…">
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="rounded-lg border border-border-subtle bg-bg-surface p-5 space-y-4">
            <Bar className="h-3 w-1/2" />
            <Bar className="h-6 w-1/3" />
          </div>
        ))}
      </div>
      <div className="grid xl:grid-cols-[1fr_340px] gap-4">
        <div className="rounded-lg border border-border-subtle bg-bg-surface p-5 space-y-3">
          <Bar className="h-3 w-1/4" />
          {Array.from({ length: 3 }, (_, i) => (
            <RowSkeleton key={i} />
          ))}
        </div>
        <div className="rounded-lg border border-border-subtle bg-bg-surface p-5 space-y-3">
          <Bar className="h-3 w-1/3" />
          {Array.from({ length: 4 }, (_, i) => (
            <Bar key={i} className="h-3 w-full" />
          ))}
        </div>
      </div>
    </SkeletonRegion>
  )
}

// Estado de error de una vista: icono, qué pasó y «Reintentar». `role="alert"`
// hace que el lector de pantalla lo lea al aparecer; el temblor breve llama la
// atención sin ser agresivo (se apaga con «reducir movimiento»).
export function ErrorState({ title, message, onRetry, retrying = false }: { title: string; message: string; onRetry?: () => void; retrying?: boolean }) {
  return (
    <div role="alert" className="sf-shake mx-auto max-w-md rounded-lg border border-status-danger-strong bg-status-danger-soft px-6 py-8 text-center space-y-3">
      <span className="mx-auto flex size-10 items-center justify-center rounded-full bg-bg-surface text-status-danger-text">
        <Icon name="alertCircle" className="size-5" />
      </span>
      <h3 className="text-label-strong text-text-primary">{title}</h3>
      <p className="text-body-small text-status-danger-text">{message}</p>
      {onRetry && (
        <button type="button" onClick={onRetry} disabled={retrying} aria-busy={retrying} className={secondaryButtonClass}>
          <Icon name="refresh" className={retrying ? 'size-4 animate-spin' : 'size-4'} />
          {retrying ? 'Reintentando…' : 'Reintentar'}
        </button>
      )}
    </div>
  )
}
