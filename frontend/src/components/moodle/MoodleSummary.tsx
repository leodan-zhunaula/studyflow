import type { ReactNode } from 'react'
import type { MoodleConnection } from '../../settings/types'
import { describeMoment, type ReviewTab } from '../../utils/reviewView'
import { Badge } from '../Badge'
import { Icon, type IconName } from '../Icon'
import { ghostButtonClass, primaryButtonClass, secondaryButtonClass } from '../ui'

// =============================================================================
// MoodleSummary — Moodle › Resumen (pantallas 07, 36 y 37 de Figma)
// =============================================================================
// Tres estados de la misma pantalla:
//   sin configurar (36)  → invita a conectar el calendario
//   con error (37)       → explica qué falló y lleva a actualizar la URL
//   conectado (07)       → estado, resultado de la última sincronización y lo pendiente de revisar
// Los números de «Última sincronización» son los que guardó el backend
// (`lastSyncSummary`): se ven al abrir la página sin tener que sincronizar de nuevo.
// -----------------------------------------------------------------------------

interface MoodleSummaryProps {
  connection: MoodleConnection
  now: Date
  timeFormat: '24h' | '12h'
  onOpenReview: (tab: ReviewTab) => void
  onOpenSettings: () => void
  onOpenHelp: () => void
}

const CARD = 'rounded-lg border border-border-subtle bg-bg-surface p-6 shadow-sm'

const REVIEW_ROWS: Array<{ tab: ReviewTab; icon: IconName; title: string; text: string }> = [
  { tab: 'missing', icon: 'archive', title: 'Ya no está en Moodle', text: 'Se borraron u ocultaron en el campus. Revisa allí y decide si conservarlas o descartarlas.' },
  { tab: 'duplicate', icon: 'copy', title: 'Posible duplicado', text: 'Se parecen en un 80 % o más a una tarea que ya tienes.' },
  { tab: 'changed', icon: 'refresh', title: 'Cambió en Moodle', text: 'Moodle actualizó una tarea que ya completaste o que habías editado.' },
  { tab: 'subject', icon: 'tag', title: 'Materias', text: 'Materias nuevas con código de curso para nombrar, o parecidas a una tuya.' },
]

function Tile({ value, label, tone }: { value: number; label: string; tone: string }) {
  return (
    <div className={`rounded-md px-4 py-3 ${tone}`}>
      <p className="text-stat-value">{value}</p>
      <p className="text-body-small">{label}</p>
    </div>
  )
}

function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`
}

export function MoodleSummary({ connection, now, timeFormat, onOpenReview, onOpenSettings, onOpenHelp }: MoodleSummaryProps) {
  const { configured, lastError, lastSyncSummary: summary, lastSyncAt } = connection

  // ----- 36: sin configurar -----
  if (!configured) {
    return (
      <div className="space-y-4">
        <section aria-labelledby="mood-state" className={CARD}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 id="mood-state" className="text-modal-title text-text-primary">
              Estado de la integración
            </h3>
            <div className="flex items-center gap-2">
              <Badge tone="warning">
                <span className="size-1.5 rounded-full bg-status-warning" />
                Sin configurar
              </Badge>
              <button type="button" onClick={onOpenSettings} className={ghostButtonClass}>
                <Icon name="settings" />
                Configurar
              </button>
            </div>
          </div>
          <p className="mt-3 text-body-small text-text-secondary">Aún no has pegado la URL de tu calendario. StudyFlow solo la guarda cifrada y nunca vuelve a mostrarla.</p>
        </section>
        <section className={`${CARD} flex flex-col items-center py-10 text-center`}>
          <span className="flex size-12 items-center justify-center rounded-full bg-accent-soft text-accent-text">
            <Icon name="cap" className="size-6" />
          </span>
          <h3 className="mt-3 text-modal-title text-text-primary">Conecta tu calendario de Moodle</h3>
          <p className="mt-1 max-w-md text-body-small text-text-secondary">Copia la URL de exportación del calendario en el campus y pégala en Configuración. Tarda 2 minutos; después se sincroniza sola al abrir la app.</p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
            <button type="button" onClick={onOpenSettings} className={primaryButtonClass}>
              Configurar Moodle
            </button>
            <button type="button" onClick={onOpenHelp} className={ghostButtonClass}>
              <Icon name="help" />
              ¿Cómo obtengo la URL?
            </button>
          </div>
        </section>
      </div>
    )
  }

  const counts = connection.reviewCounts
  const total = connection.reviewCount
  const rows = REVIEW_ROWS.filter((row) => counts[row.tab] > 0)

  return (
    <div className="space-y-4">
      {/* ----- 37: error de la última sincronización ----- */}
      {lastError && (
        <div role="alert" className="flex flex-wrap items-center gap-3 rounded-lg bg-status-danger-soft px-5 py-4 text-body-small text-text-primary">
          <span className="text-status-danger-text">
            <Icon name="alertCircle" className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-label text-text-primary">No pudimos sincronizar con Moodle</p>
            <p className="text-text-secondary">{lastError.message} Tus tareas no se han tocado.</p>
          </div>
          <button type="button" onClick={onOpenSettings} className={secondaryButtonClass}>
            Actualizar URL
          </button>
        </div>
      )}

      <section aria-labelledby="mood-state" className={CARD}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 id="mood-state" className="text-modal-title text-text-primary">
            Estado de la integración
          </h3>
          <div className="flex items-center gap-2">
            {lastError ? (
              <Badge tone="danger">
                <span className="size-1.5 rounded-full bg-status-danger" />
                Error de conexión
              </Badge>
            ) : (
              <Badge tone="success">
                <span className="size-1.5 rounded-full bg-status-success" />
                Conectado
              </Badge>
            )}
            <button type="button" onClick={onOpenSettings} className={ghostButtonClass}>
              <Icon name="settings" />
              Configurar
            </button>
          </div>
        </div>
        <p className="mt-3 text-body-small text-text-secondary">
          Sincroniza al abrir la app y con «Sincronizar ahora». Moodle manda en título, descripción, fecha y materia; la prioridad y «completada» son tuyas. El token nunca se muestra.
        </p>
      </section>

      {/* ----- 07: última sincronización correcta ----- */}
      <section aria-labelledby="mood-last" className={CARD}>
        <h3 id="mood-last" className="text-modal-title text-text-primary">
          {summary && lastSyncAt ? `Última sincronización${lastError ? ' correcta' : ''} · ${describeMoment(lastSyncAt, now, timeFormat)}` : 'Última sincronización'}
        </h3>
        {summary ? (
          <>
            <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Tile value={summary.created} label="Nuevas" tone="bg-status-success-soft text-status-success-text" />
              <Tile value={summary.updated} label="Actualizadas" tone="bg-status-info-soft text-status-info-text" />
              <Tile value={summary.skipped} label="Sin cambios" tone="bg-bg-surface-hover text-text-primary" />
              <Tile value={summary.duplicatesDiscarded} label="Duplicados descartados" tone="bg-bg-surface-hover text-text-primary" />
            </div>
            <p className="mt-3 text-body-small text-text-secondary">
              {plural(summary.processed, 'evento leído', 'eventos leídos')}
              {summary.dismissed > 0 && `; además, ${summary.dismissed} ${summary.dismissed === 1 ? 'ignorado porque lo descartaste' : 'ignorados porque los descartaste'}`}
              {summary.subjectsCreated > 0 && ` y ${plural(summary.subjectsCreated, 'materia nueva', 'materias nuevas')} para nombrar`}. Los duplicados exactos (misma huella) se descartan solos.
            </p>
          </>
        ) : (
          <p className="mt-3 text-body-small text-text-secondary">Todavía no hay una sincronización correcta. Pulsa «Sincronizar ahora» para traer tus entregas.</p>
        )}
      </section>

      {/* ----- 07: pendiente de revisión ----- */}
      <section aria-labelledby="mood-pending" className={CARD}>
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <h3 id="mood-pending" className="text-modal-title text-text-primary">
              Pendiente de revisión
            </h3>
            {total > 0 && <span className="rounded-full bg-accent-soft px-2 text-count text-accent-text">{total}</span>}
          </div>
          <button type="button" onClick={() => onOpenReview(rows[0]?.tab ?? 'missing')} className={ghostButtonClass}>
            Ir a Revisión
          </button>
        </div>
        {rows.length === 0 ? (
          <p className="mt-3 flex items-center gap-2 text-body-small text-text-secondary">
            <span className="text-status-success-text">
              <Icon name="checkCircle" />
            </span>
            Todo revisado: no hay nada pendiente de Moodle.
          </p>
        ) : (
          <ul className="mt-4 space-y-2.5">
            {rows.map((row) => (
              <ReviewRow key={row.tab} icon={row.icon} title={row.title} text={row.text} count={counts[row.tab]} onReview={() => onOpenReview(row.tab)} />
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}

function ReviewRow({ icon, title, text, count, onReview }: { icon: IconName; title: string; text: string; count: number; onReview: () => void }): ReactNode {
  return (
    <li className="flex flex-wrap items-center gap-3 rounded-md border border-border-subtle px-4 py-3">
      <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-accent-soft text-accent-text">
        <Icon name={icon} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-label text-text-primary">{title}</p>
        <p className="text-body-small text-text-secondary">{text}</p>
      </div>
      <span className="rounded-full bg-accent-soft px-2 text-count text-accent-text" aria-label={`${count} pendientes`}>
        {count}
      </span>
      <button type="button" onClick={onReview} className={secondaryButtonClass} aria-label={`Revisar ${title}`}>
        Revisar
      </button>
    </li>
  )
}
