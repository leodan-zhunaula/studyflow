import { useState } from 'react'
import type { Task } from '../types'
import type { MonthCursor } from '../viewTypes'
import { WEEKDAY_LABELS, buildMonthGrid, formatMonthTitle, groupTasksByDate } from '../utils/calendar'
import { formatLongDate, parseDateKey } from '../utils/date'

// =============================================================================
// MiniCalendar — calendario compacto de la barra lateral
// =============================================================================
// Siempre visible: de un vistazo ves qué días tienen tareas pendientes (punto
// cian) o vencidas (punto rosa). Al hacer clic en un día, App abre la vista
// Calendario en ese día.
// A diferencia de CalendarView, el MES visible sí es estado local: hojear meses
// aquí no debe mover el calendario grande.
// -----------------------------------------------------------------------------

interface MiniCalendarProps {
  tasks: Task[]
  today: string
  selectedDate: string
  onSelectDate: (date: string) => void
}

export function MiniCalendar({ tasks, today, selectedDate, onSelectDate }: MiniCalendarProps) {
  // useState acepta una FUNCIÓN como valor inicial: solo se ejecuta en el
  // primer render (en los siguientes React ignora el valor inicial).
  const [month, setMonth] = useState<MonthCursor>(() => {
    const date = parseDateKey(today)
    return { year: date.getFullYear(), month: date.getMonth() }
  })

  const grid = buildMonthGrid(month.year, month.month)
  const tasksByDate = groupTasksByDate(tasks.filter((t) => !t.completed))

  function shiftMonth(delta: number) {
    const date = new Date(month.year, month.month + delta, 1)
    setMonth({ year: date.getFullYear(), month: date.getMonth() })
  }

  return (
    <div className="rounded-2xl border border-white/[0.06] bg-white/[0.02] p-3">
      <div className="flex items-center justify-between mb-2">
        <span className="text-xs font-semibold text-slate-200">{formatMonthTitle(month.year, month.month)}</span>
        <div className="flex items-center">
          <button
            type="button"
            onClick={() => shiftMonth(-1)}
            className="p-1 rounded-full text-slate-500 hover:text-white hover:bg-white/[0.06]"
            aria-label="Mes anterior"
          >
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
            </svg>
          </button>
          <button
            type="button"
            onClick={() => shiftMonth(1)}
            className="p-1 rounded-full text-slate-500 hover:text-white hover:bg-white/[0.06]"
            aria-label="Mes siguiente"
          >
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
            </svg>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-7 gap-y-0.5 text-center">
        {WEEKDAY_LABELS.map((label) => (
          <span key={label} className="font-mono text-[9px] uppercase text-slate-600 pb-1">
            {label.charAt(0)}
          </span>
        ))}
        {grid.map((cell) => {
          const pending = tasksByDate[cell.key]?.length ?? 0
          const overdue = pending > 0 && cell.key < today
          const isTodayCell = cell.key === today
          const isSelected = cell.key === selectedDate
          return (
            <button
              key={cell.key}
              type="button"
              onClick={() => onSelectDate(cell.key)}
              aria-label={`${formatLongDate(cell.key)}${pending ? `, ${pending} pendientes` : ''}`}
              className={`relative mx-auto w-7 h-7 rounded-full font-mono text-[11px] transition-colors ${
                isTodayCell
                  ? 'bg-gradient-to-tr from-blue-600 to-cyan-400 text-white font-semibold'
                  : isSelected
                    ? 'ring-1 ring-cyan-400/60 text-white'
                    : 'text-slate-400 hover:bg-white/[0.06] hover:text-white'
              } ${cell.inMonth ? '' : 'opacity-30'}`}
            >
              {cell.day}
              {pending > 0 && (
                <span
                  className={`absolute bottom-0.5 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full ${
                    overdue ? 'bg-rose-400' : isTodayCell ? 'bg-white' : 'bg-cyan-400'
                  }`}
                />
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}
