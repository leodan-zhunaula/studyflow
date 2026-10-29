import type { Subject, Task } from '../types'
import type { MonthCursor } from '../viewTypes'
import { WEEKDAY_LABELS, buildMonthGrid, formatMonthTitle, groupTasksByDate } from '../utils/calendar'
import { formatLongDate, parseDateKey } from '../utils/date'
import { getSubjectDotClass } from '../utils/subjectPresets'
import { TaskItem } from './TaskItem'

// =============================================================================
// CalendarView — mes completo + panel con las tareas del día elegido
// =============================================================================
// Este componente NO guarda estado propio: el mes visible y el día elegido
// llegan por props desde App, y cuando el usuario cambia algo lo AVISA con
// `onChangeMonth` / `onSelectDate`. Se le llama "componente controlado".
// ¿Por qué? Porque el mini calendario de la barra lateral también necesita
// cambiar el día elegido; si el estado viviera aquí dentro, no podría.
// -----------------------------------------------------------------------------

interface CalendarViewProps {
  tasks: Task[]
  subjects: Subject[]
  today: string
  month: MonthCursor
  onChangeMonth: (month: MonthCursor) => void
  selectedDate: string
  onSelectDate: (date: string) => void
  onToggle: (id: string) => void
  onEdit: (task: Task) => void
  onDelete: (id: string) => void
  onOpen: (task: Task) => void
  onAddOnDate: (date: string) => void
}

const MAX_CHIPS = 2 // tareas visibles por celda antes de "+N"

export function CalendarView({
  tasks,
  subjects,
  today,
  month,
  onChangeMonth,
  selectedDate,
  onSelectDate,
  onToggle,
  onEdit,
  onDelete,
  onOpen,
  onAddOnDate,
}: CalendarViewProps) {
  const grid = buildMonthGrid(month.year, month.month)
  const tasksByDate = groupTasksByDate(tasks)
  const selectedTasks = tasksByDate[selectedDate] ?? []
  const selectedPending = selectedTasks.filter((t) => !t.completed).length

  // Resumen del mes visible (estilo "métrica" de genesis.live).
  const monthPrefix = `${month.year}-${String(month.month + 1).padStart(2, '0')}`
  const monthPending = tasks.filter((t) => !t.completed && t.dueDate?.startsWith(monthPrefix)).length

  function shiftMonth(delta: number) {
    // new Date corrige el desborde: mes 12 → enero del año siguiente.
    const date = new Date(month.year, month.month + delta, 1)
    onChangeMonth({ year: date.getFullYear(), month: date.getMonth() })
  }

  function goToToday() {
    const date = parseDateKey(today)
    onChangeMonth({ year: date.getFullYear(), month: date.getMonth() })
    onSelectDate(today)
  }

  const selectedTitle = formatLongDate(selectedDate)

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
      {/* ---------- Mes ---------- */}
      <section className="glass rounded-3xl p-4 sm:p-5" aria-label="Calendario mensual">
        <header className="flex flex-wrap items-end justify-between gap-3 mb-4">
          <div>
            <p className="label-mono text-slate-500">
              {monthPending} {monthPending === 1 ? 'pendiente' : 'pendientes'} este mes
            </p>
            <h3 className="mt-1 text-2xl font-semibold tracking-[-0.03em] text-white">
              {formatMonthTitle(month.year, month.month)}
            </h3>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              className="p-2 rounded-full border border-white/10 text-slate-300 hover:text-white hover:bg-white/[0.06] transition-colors"
              aria-label="Mes anterior"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
              </svg>
            </button>
            <button
              type="button"
              onClick={goToToday}
              className="px-3.5 py-1.5 rounded-full border border-white/10 text-xs font-medium text-slate-200 hover:bg-white/[0.06] transition-colors"
            >
              Hoy
            </button>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              className="p-2 rounded-full border border-white/10 text-slate-300 hover:text-white hover:bg-white/[0.06] transition-colors"
              aria-label="Mes siguiente"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
              </svg>
            </button>
          </div>
        </header>

        <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
          {WEEKDAY_LABELS.map((label) => (
            <div key={label} className="label-mono text-slate-500 text-center pb-1.5">
              {label}
            </div>
          ))}

          {grid.map((cell) => {
            const dayTasks = tasksByDate[cell.key] ?? []
            const pending = dayTasks.filter((t) => !t.completed)
            const isPast = cell.key < today
            const hasOverdue = isPast && pending.length > 0
            const isTodayCell = cell.key === today
            const isSelected = cell.key === selectedDate

            return (
              <button
                key={cell.key}
                type="button"
                onClick={() => onSelectDate(cell.key)}
                aria-pressed={isSelected}
                aria-label={`${formatLongDate(cell.key)}: ${
                  pending.length === 0 ? 'sin tareas pendientes' : `${pending.length} pendientes`
                }${hasOverdue ? ', vencidas' : ''}`}
                className={`relative flex flex-col items-stretch text-left rounded-xl sm:rounded-2xl border p-1 sm:p-1.5 h-14 sm:h-24 transition-all ${
                  isSelected
                    ? 'border-cyan-400/60 bg-cyan-500/[0.08] ring-1 ring-cyan-400/30'
                    : hasOverdue
                      ? 'border-rose-500/25 bg-rose-500/[0.04] hover:bg-rose-500/[0.08]'
                      : 'border-white/[0.05] hover:border-white/15 hover:bg-white/[0.04]'
                } ${cell.inMonth ? '' : 'opacity-35'}`}
              >
                <span
                  className={`font-mono text-[11px] sm:text-xs w-6 h-6 flex items-center justify-center rounded-full self-start ${
                    isTodayCell
                      ? 'bg-gradient-to-tr from-blue-600 to-cyan-400 text-white font-semibold shadow-[0_0_10px_rgba(34,211,238,0.5)]'
                      : 'text-slate-300'
                  }`}
                >
                  {cell.day}
                </span>

                {/* Móvil: solo puntos (no caben textos). */}
                {pending.length > 0 && (
                  <span className="sm:hidden mt-auto flex justify-center gap-0.5 pb-0.5">
                    {pending.slice(0, 3).map((t) => (
                      <span key={t.id} className={`w-1.5 h-1.5 rounded-full ${hasOverdue ? 'bg-rose-400' : 'bg-cyan-400'}`} />
                    ))}
                  </span>
                )}

                {/* Escritorio: títulos de las primeras tareas. */}
                <span className="hidden sm:flex flex-col gap-0.5 mt-1 min-w-0">
                  {pending.slice(0, MAX_CHIPS).map((t) => {
                    const subject = subjects.find((s) => s.id === t.subjectId)
                    return (
                      <span
                        key={t.id}
                        className={`flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10.5px] leading-tight truncate ${
                          hasOverdue ? 'bg-rose-500/15 text-rose-200' : 'bg-white/[0.06] text-slate-200'
                        }`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${subject ? getSubjectDotClass(subject.color) : 'bg-slate-400'}`} />
                        <span className="truncate">{t.title}</span>
                      </span>
                    )
                  })}
                  {pending.length > MAX_CHIPS && (
                    <span className="font-mono text-[10px] text-slate-400 px-1">+{pending.length - MAX_CHIPS} más</span>
                  )}
                </span>
              </button>
            )
          })}
        </div>

        {/* Leyenda: el usuario no tiene que adivinar qué significa cada color
            (Nielsen: reconocer antes que recordar). */}
        <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-[11px] text-slate-400">
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-gradient-to-tr from-blue-600 to-cyan-400" /> Hoy
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-cyan-400" /> Con tareas pendientes
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-rose-400" /> Con tareas vencidas
          </span>
        </div>
      </section>

      {/* ---------- Día seleccionado ---------- */}
      <aside className="glass rounded-3xl p-5 flex flex-col lg:sticky lg:top-24 lg:self-start" aria-labelledby="day-title">
        <p className="label-mono text-cyan-400">{selectedDate === today ? 'Hoy' : 'Día seleccionado'}</p>
        <h3 id="day-title" className="mt-1 text-lg font-semibold tracking-[-0.02em] text-white first-letter:uppercase">
          {selectedTitle}
        </h3>
        <p className="mt-1 text-xs text-slate-400">
          {selectedTasks.length === 0
            ? 'Día libre: no hay tareas con esta fecha.'
            : `${selectedPending} pendiente${selectedPending === 1 ? '' : 's'} · ${selectedTasks.length - selectedPending} completada${
                selectedTasks.length - selectedPending === 1 ? '' : 's'
              }`}
        </p>

        {selectedTasks.length > 0 && (
          <ul className="mt-4 space-y-2">
            {selectedTasks.map((task) => (
              <TaskItem
                key={task.id}
                task={task}
                subjects={subjects}
                onToggle={onToggle}
                onEdit={onEdit}
                onDelete={onDelete}
                onOpen={onOpen}
                compact
              />
            ))}
          </ul>
        )}

        <button
          type="button"
          onClick={() => onAddOnDate(selectedDate)}
          className="mt-4 w-full flex items-center justify-center gap-2 py-2.5 rounded-full border border-dashed border-white/15 text-xs font-medium text-slate-300 hover:text-cyan-300 hover:border-cyan-400/50 hover:bg-cyan-500/[0.05] transition-all"
        >
          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
          </svg>
          Añadir tarea para este día
        </button>
      </aside>
    </div>
  )
}
