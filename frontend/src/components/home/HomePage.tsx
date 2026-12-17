import { useMemo, useState } from 'react'
import type { Subject, Task } from '../../types'
import type { StatsState } from '../../hooks/useStats'
import { computeHistoricProgress, computeHomeStats, subjectProgress, upcomingDeliveries } from '../../utils/home'
import { getSubjectDotClass } from '../../utils/subjectPresets'
import { Icon, type IconName } from '../Icon'
import { TaskItem } from '../TaskItem'
import { secondaryButtonClass, surfaceFieldClass } from '../ui'

// =============================================================================
// HomePage — Inicio (pantallas 01 y 53)
// =============================================================================
// Resumen con DATOS REALES de las tareas (las mismas que Tareas): cuatro métricas,
// las próximas entregas y el avance por materia. La tarjeta «Pregunta a tus apuntes»
// es del asistente (fuera del MVP): solo lleva a su pantalla, que usa datos de ejemplo.
// -----------------------------------------------------------------------------

interface HomePageProps {
  tasks: Task[]
  subjects: Subject[]
  today: string
  nowTime: string
  onToggle: (id: string) => void
  onEdit: (task: Task) => void
  onDelete: (id: string) => void
  onOpen: (task: Task) => void
  onSeeAll: () => void
  onAsk: () => void
  // Materias que Moodle dejó por nombrar o fusionar (dato real: MoodleConnection.reviewCounts.subject).
  subjectsToReview: number
  onReviewSubjects: () => void
  // «Completado · histórico»: contador del backend (GET /api/stats, CP-011) que no baja al borrarse las
  // completadas a las 24 h. Lo coordina `useStats`; aquí solo se pinta.
  historic: StatsState
}

function StatCard({ label, value, icon, tone, children }: { label: string; value: string; icon: IconName; tone: string; children?: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-border-subtle bg-bg-surface p-5 shadow-sm">
      <div className="flex items-start justify-between gap-2">
        <p className="text-body-small text-text-secondary">{label}</p>
        <span className={`flex size-8 items-center justify-center rounded-md ${tone}`}>
          <Icon name={icon} />
        </span>
      </div>
      <p className="mt-2 text-page-title text-text-primary">{value}</p>
      {children}
    </div>
  )
}

export function HomePage({ tasks, subjects, today, nowTime, onToggle, onEdit, onDelete, onOpen, onSeeAll, onAsk, subjectsToReview, onReviewSubjects, historic }: HomePageProps) {
  const [question, setQuestion] = useState('')
  const stats = useMemo(() => computeHomeStats(tasks, today, nowTime), [tasks, today, nowTime])
  const progressHistoric = useMemo(() => (historic.stats ? computeHistoricProgress(historic.stats) : null), [historic.stats])
  const deliveries = useMemo(() => upcomingDeliveries(tasks, 4), [tasks])
  const progress = useMemo(() => subjectProgress(tasks, subjects), [tasks, subjects])

  return (
    <div className="sf-fade-in space-y-6">
      {/* Aviso de materias por revisar (v0.5, punto 7). Sale de `reviewCounts.subject`, que ya
          da el backend: si es 0 no se muestra, y desaparece solo al resolver la última. */}
      {subjectsToReview > 0 && (
        <div className="flex flex-wrap items-center gap-3 rounded-md bg-status-info-soft px-4 py-3">
          <Icon name="info" className="size-4 shrink-0 text-status-info-text" />
          <div className="min-w-0 flex-1">
            <p className="text-label-strong text-text-primary">
              {subjectsToReview === 1 ? '1 materia de Moodle espera revisión' : `${subjectsToReview} materias de Moodle esperan revisión`}
            </p>
            <p className="text-body-small text-status-info-text">
              Son cursos nuevos sin materia en StudyFlow. Sus tareas quedan «Sin materia» hasta que elijas a dónde van.
            </p>
          </div>
          <button type="button" onClick={onReviewSubjects} className={secondaryButtonClass}>
            Revisar materias
          </button>
        </div>
      )}

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <StatCard label="Total de tareas" value={String(stats.total)} icon="list" tone="bg-status-info-soft text-status-info-text" />
        <StatCard label="Pendientes" value={String(stats.pending)} icon="clock" tone="bg-status-warning-soft text-status-warning-text" />
        <StatCard label="Vencidas" value={String(stats.overdue)} icon="alertCircle" tone="bg-status-danger-soft text-status-danger-text" />
        {/* «histórico» (decisión del 16 dic, CP-011): las completadas se borran a las 24 h y este número NO
            debe bajar, así que sale de `GET /api/stats` y no de contar las tareas que hay. */}
        <StatCard
          label="Completado · histórico"
          value={progressHistoric ? `${progressHistoric.percent} % (${progressHistoric.completed}/${progressHistoric.total})` : '—'}
          icon="checkCircle"
          tone="bg-status-success-soft text-status-success-text"
        >
          {progressHistoric ? (
            <div className="mt-3 h-1.5 rounded-full bg-border-subtle" role="progressbar" aria-label="Tareas completadas" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progressHistoric.percent}>
              <div className="h-full rounded-full bg-status-success transition-[width] duration-500" style={{ width: `${progressHistoric.percent}%` }} />
            </div>
          ) : historic.loading ? (
            <p role="status" className="mt-3 text-badge text-text-muted">Cargando…</p>
          ) : (
            <p role="alert" className="mt-3 text-badge text-status-danger-text">
              No se pudo cargar.{' '}
              <button type="button" onClick={historic.reload} className="underline hover:no-underline">Reintentar</button>
            </p>
          )}
        </StatCard>
      </div>

      <div className="grid gap-4 xl:grid-cols-[1fr_340px]">
        <section className="rounded-lg border border-border-subtle bg-bg-surface p-5" aria-labelledby="home-deliveries">
          <div className="mb-3 flex items-center justify-between">
            <h3 id="home-deliveries" className="text-label-strong text-text-primary">Próximas entregas</h3>
            <button type="button" onClick={onSeeAll} className="flex items-center gap-1 text-label-small text-accent-text hover:underline">
              Ver todas <Icon name="chevronRight" className="size-3" />
            </button>
          </div>
          {deliveries.length === 0 ? (
            <p className="py-8 text-center text-body-small text-text-muted">No tienes entregas pendientes con fecha.</p>
          ) : (
            <ul className="space-y-2.5">
              {deliveries.map((task) => (
                <TaskItem key={task.id} task={task} subjects={subjects} onToggle={onToggle} onEdit={onEdit} onDelete={onDelete} onOpen={onOpen} />
              ))}
            </ul>
          )}
        </section>

        <div className="space-y-4">
          <section className="rounded-lg border border-border-subtle bg-bg-surface p-5" aria-labelledby="home-subjects">
            <h3 id="home-subjects" className="mb-3 text-label-strong text-text-primary">Por materia</h3>
            {progress.length === 0 ? (
              <p className="text-body-small text-text-muted">Aún no tienes materias.</p>
            ) : (
              <ul className="space-y-3.5">
                {progress.map(({ subject, done, total, percent }) => (
                  <li key={subject.id}>
                    <div className="flex items-center justify-between gap-2 text-body-small">
                      <span className="flex min-w-0 items-center gap-2 text-text-primary">
                        <span className={`size-2.5 shrink-0 rounded-full ${getSubjectDotClass(subject.color)}`} />
                        <span className="truncate">{subject.name}</span>
                      </span>
                      <span className="text-text-secondary">{done}/{total}</span>
                    </div>
                    <div className="mt-1.5 h-1.5 rounded-full bg-border-subtle" role="progressbar" aria-label={`Avance de ${subject.name}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
                      <div className={`h-full rounded-full ${getSubjectDotClass(subject.color)} transition-[width] duration-500`} style={{ width: `${percent}%` }} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="rounded-lg border border-border-subtle bg-bg-surface p-5" aria-labelledby="home-ask">
            <h3 id="home-ask" className="text-label-strong text-text-primary">Pregunta a tus apuntes</h3>
            <p className="mt-2 text-body-small text-text-secondary">PDFs listos en tus materias. Las respuestas citan documento y página. <span className="text-text-muted">(Ejemplo: el asistente llegará más adelante.)</span></p>
            <label htmlFor="home-question" className="mt-3 block text-label-small text-text-secondary">Pregunta</label>
            <input id="home-question" value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="¿Qué es el control de congestión?" className={`${surfaceFieldClass} mt-1.5`} />
            <button type="button" onClick={onAsk} className="mt-3 inline-flex w-full min-h-11 md:min-h-0 items-center justify-center gap-2 rounded-full bg-accent-soft px-4 py-2 text-button text-accent-text hover:bg-bg-surface-hover transition-colors">
              <Icon name="sparkles" />
              Preguntar al asistente
            </button>
          </section>
        </div>
      </div>
    </div>
  )
}
