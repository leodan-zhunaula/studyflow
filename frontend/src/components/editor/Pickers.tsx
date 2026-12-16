import { useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import type { Subject } from '../../types'
import { buildMonthGrid, formatMonthTitle, WEEKDAY_LABELS } from '../../utils/calendar'
import { addDays, parseDateKey } from '../../utils/date'
import { getSubjectDotClass } from '../../utils/subjectPresets'
import { defaultCustomReminder, describeCustomHeader, describeReminderValue, REMINDER_PRESETS, type ReminderValue } from '../../utils/reminder'
import { PENDING } from '../../api/pendingBackend'
import { describeDueChoice, filterSubjects, nextMonday, parseTimeInput, REMINDER_OPTIONS, subjectNameExists, TIME_SUGGESTIONS, type ReminderChoice } from '../../utils/taskEditor'
import { Icon, type IconName } from '../Icon'
import { Popover } from '../Popover'

// =============================================================================
// Pickers — los selectores del editor de tarea (pantallas 10, 11, 12 y 35)
// =============================================================================
// Cada uno es un botón con el valor actual y una flecha; al pulsarlo abre un Popover.
// Todos son CONTROLADOS: reciben el valor y avisan con `onChange`; quien decide es el
// editor. El botón lleva `aria-haspopup` y `aria-expanded` para los lectores de pantalla.
// -----------------------------------------------------------------------------

interface FieldProps {
  label: string
  note?: string // «Lo actualiza Moodle»
  icon: ReactNode
  value: ReactNode
  open: boolean
  onToggle: () => void
  buttonRef: React.RefObject<HTMLButtonElement | null>
  children?: ReactNode // el Popover, si está abierto
}

export function PickerField({ label, note, icon, value, open, onToggle, buttonRef, children }: FieldProps) {
  return (
    <div className="border-b border-border-subtle py-3 last:border-b-0">
      <div className="flex items-center justify-between gap-2">
        <span className="text-label-small text-text-secondary">{label}</span>
        {note && (
          <span className="flex items-center gap-1 text-badge text-text-muted">
            <Icon name="cap" className="size-3" /> {note}
          </span>
        )}
      </div>
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`${label}: abrir selector`}
        onClick={onToggle}
        className={`mt-1.5 flex min-h-11 md:min-h-0 w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-body text-text-primary transition-colors ${open ? 'bg-accent-soft text-accent-text' : 'hover:bg-bg-surface-hover'}`}
      >
        <span className="flex size-4 shrink-0 items-center justify-center">{icon}</span>
        <span className="min-w-0 flex-1 truncate">{value}</span>
        <Icon name="chevronDown" className="size-4 text-text-secondary" />
      </button>
      {children}
    </div>
  )
}

function OptionRow({ selected, onClick, children, right }: { selected: boolean; onClick: () => void; children: ReactNode; right?: ReactNode }) {
  return (
    <button
      type="button"
      role="option"
      aria-selected={selected}
      onClick={onClick}
      className={`flex w-full min-h-11 md:min-h-0 items-center gap-2.5 rounded-md px-3 py-2 text-left text-body ${selected ? 'bg-accent-soft text-accent-text' : 'text-text-primary hover:bg-bg-surface-hover'}`}
    >
      {children}
      <span className="ml-auto flex items-center gap-2 text-body-small text-text-secondary">
        {right}
        {selected && <Icon name="check" className="size-4 text-accent-text" />}
      </span>
    </button>
  )
}

// ---------------------------------------------------------------------------
// Materia (pantalla 12): búsqueda, lista y «Crear materia «…»».
// ---------------------------------------------------------------------------
export function SubjectPicker({
  subjects,
  value,
  note,
  onChange,
  onCreate,
}: {
  subjects: Subject[]
  value: string | null
  note?: string
  onChange: (id: string | null) => void
  onCreate: (name: string) => Promise<Subject | null>
}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [creating, setCreating] = useState(false)
  const [error, setError] = useState('')
  const ref = useRef<HTMLButtonElement>(null)
  const current = subjects.find((s) => s.id === value)
  const matches = useMemo(() => filterSubjects(subjects, query), [subjects, query])
  const trimmed = query.trim()
  const canCreate = trimmed !== '' && !subjectNameExists(subjects, trimmed)

  function close() {
    setOpen(false)
    setQuery('')
    setError('')
  }

  async function create() {
    if (!canCreate || creating) return
    setCreating(true)
    const made = await onCreate(trimmed)
    setCreating(false)
    if (made) {
      onChange(made.id)
      close()
    } else setError('No se pudo crear la materia. Inténtalo de nuevo.')
  }

  return (
    <PickerField
      label="Materia"
      note={note}
      buttonRef={ref}
      open={open}
      onToggle={() => (open ? close() : setOpen(true))}
      icon={<span className={`size-2.5 rounded-full ${current ? getSubjectDotClass(current.color) : 'border border-dashed border-text-muted'}`} />}
      value={current ? current.name : <span className="text-text-muted">Sin materia</span>}
    >
      {open && (
        <Popover anchor={ref} onClose={close} width={280} label="Elegir materia">
          <div className="p-2">
            <div className="relative">
              <label htmlFor="subject-picker-search" className="sr-only">Buscar o crear materia</label>
              <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-text-muted" />
              <input
                id="subject-picker-search"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    if (canCreate && matches.length === 0) void create()
                    else if (matches.length > 0) {
                      onChange(matches[0].id)
                      close()
                    }
                  }
                }}
                placeholder="Buscar o crear materia…"
                className="w-full rounded-sm border border-accent-default bg-bg-input py-2 pl-8 pr-3 text-body text-text-primary placeholder:text-text-muted"
              />
            </div>
            <div role="listbox" aria-label="Materias" className="mt-1.5">
              <OptionRow selected={value === null} onClick={() => { onChange(null); close() }}>
                <span className="size-2.5 rounded-full border border-dashed border-text-muted" /> Sin materia
              </OptionRow>
              {matches.map((s) => (
                <OptionRow key={s.id} selected={s.id === value} onClick={() => { onChange(s.id); close() }}>
                  <span className={`size-2.5 rounded-full ${getSubjectDotClass(s.color)}`} /> {s.name}
                </OptionRow>
              ))}
              {matches.length === 0 && !canCreate && <p className="px-3 py-2 text-body-small text-text-muted">Sin resultados.</p>}
            </div>
            {canCreate && (
              <div className="mt-1.5 border-t border-border-subtle pt-1.5">
                <button type="button" onClick={() => void create()} disabled={creating} className="flex w-full min-h-11 md:min-h-0 items-center gap-2.5 rounded-md bg-accent-soft px-3 py-2 text-left text-body text-accent-text disabled:opacity-60">
                  <Icon name="plus" className="size-4" />
                  {creating ? 'Creando…' : `Crear materia «${trimmed}»`}
                  <span className="ml-auto text-body-small text-text-secondary">Enter</span>
                </button>
              </div>
            )}
            {error && <p role="alert" className="mt-1.5 px-3 text-badge text-status-danger-text">{error}</p>}
          </div>
        </Popover>
      )}
    </PickerField>
  )
}

// ---------------------------------------------------------------------------
// Fecha y hora (pantalla 11): atajos, mes y hora opcional.
// ---------------------------------------------------------------------------
// Contenido del selector de fecha y hora (atajos opcionales, mes y hora). Se usa en el campo
// «Fecha» y, sin atajos, en «Recordatorio › Personalizado…» (pantalla 60).
export function DateTimePanel({
  dueDate,
  dueTime,
  today,
  busyDates,
  onChange,
  onClose,
  showShortcuts = true,
  header,
}: {
  dueDate: string | null
  dueTime: string | null
  today: string
  busyDates: Set<string>
  onChange: (dueDate: string | null, dueTime: string | null) => void
  onClose: () => void
  showShortcuts?: boolean
  // Texto de la cabecera; por defecto, la fecha elegida («Sáb 12 dic · 23:59»).
  header?: string
}) {
  const [month, setMonth] = useState(() => {
    const d = parseDateKey(dueDate ?? today)
    return { year: d.getFullYear(), month: d.getMonth() }
  })
  const [timeOpen, setTimeOpen] = useState(false)
  const [timeText, setTimeText] = useState('')
  const grid = useMemo(() => buildMonthGrid(month.year, month.month), [month])

  function shiftMonth(delta: number) {
    setMonth((m) => {
      const d = new Date(m.year, m.month + delta, 1)
      return { year: d.getFullYear(), month: d.getMonth() }
    })
  }

  function weekday(key: string): string {
    return parseDateKey(key).toLocaleDateString('es-ES', { weekday: 'short' }).replace('.', '')
  }

  const shortcuts: Array<{ id: string; label: string; icon: IconName; value: string | null; right: string }> = [
    { id: 'today', label: 'Hoy', icon: 'calendar', value: today, right: weekday(today) },
    { id: 'tomorrow', label: 'Mañana', icon: 'clock', value: addDays(today, 1), right: weekday(addDays(today, 1)) },
    { id: 'week', label: 'Próxima semana', icon: 'calendar', value: nextMonday(today), right: `${weekday(nextMonday(today))} ${parseDateKey(nextMonday(today)).getDate()}` },
    { id: 'none', label: 'Sin fecha', icon: 'close', value: null, right: '' },
  ]

  function pickDate(value: string | null) {
    onChange(value, value ? dueTime : null)
    if (value === null) onClose()
  }

  function applyTime(raw: string) {
    // «23:59» es el fin del día: se guarda como «sin hora» (contrato § 2.1).
    const parsed = raw === '23:59' ? '23:59' : parseTimeInput(raw)
    if (!parsed || !dueDate) return
    onChange(dueDate, parsed === '23:59' ? null : parsed)
    setTimeText('')
    setTimeOpen(false)
  }

  const timeInvalid = timeText.trim() !== '' && parseTimeInput(timeText) === null


  return (
    <>
          <div className="flex items-center gap-2.5 border-b border-border-subtle px-4 py-3 text-label-strong text-text-primary">
            <Icon name="calendar" /> {header ?? describeDueChoice(dueDate, dueTime)}
          </div>
          {showShortcuts && (
            <div role="listbox" aria-label="Atajos de fecha" className="p-1.5">
              {shortcuts.map((s) => (
                <OptionRow key={s.id} selected={s.value === dueDate} onClick={() => pickDate(s.value)} right={s.right}>
                  <Icon name={s.icon} className="size-4" /> {s.label}
                </OptionRow>
              ))}
            </div>
          )}
          <div className={`px-4 pb-3 pt-3 ${showShortcuts ? 'border-t border-border-subtle' : ''}`}>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-label-strong text-text-primary">{formatMonthTitle(month.year, month.month).toLowerCase()}</span>
              <span className="flex">
                <button type="button" onClick={() => shiftMonth(-1)} aria-label="Mes anterior" className="inline-flex size-8 items-center justify-center rounded-full hover:bg-bg-surface-hover">
                  <Icon name="chevronRight" className="size-4 rotate-180" />
                </button>
                <button type="button" onClick={() => shiftMonth(1)} aria-label="Mes siguiente" className="inline-flex size-8 items-center justify-center rounded-full hover:bg-bg-surface-hover">
                  <Icon name="chevronRight" className="size-4" />
                </button>
              </span>
            </div>
            <div role="grid" aria-label={formatMonthTitle(month.year, month.month)} className="grid grid-cols-7 text-center text-badge">
              {WEEKDAY_LABELS.map((w) => (
                <span key={w} role="columnheader" className="py-1 text-text-secondary">{w.charAt(0)}</span>
              ))}
              {grid.map((d) => {
                const selected = d.key === dueDate
                return (
                  <button
                    key={d.key}
                    type="button"
                    role="gridcell"
                    aria-selected={selected}
                    aria-label={describeDueChoice(d.key, null).split(' · ')[0]}
                    onClick={() => pickDate(d.key)}
                    className={`relative mx-auto flex size-8 items-center justify-center rounded-full text-body-small ${
                      selected ? 'bg-accent-strong text-text-on-accent' : d.inMonth ? 'text-text-primary hover:bg-bg-surface-hover' : 'text-text-muted hover:bg-bg-surface-hover'
                    } ${d.key === today && !selected ? 'ring-1 ring-accent-default' : ''}`}
                  >
                    {d.day}
                    {busyDates.has(d.key) && <span className={`absolute bottom-0.5 size-1 rounded-full ${selected ? 'bg-text-on-accent' : 'bg-accent-default'}`} aria-hidden="true" />}
                  </button>
                )
              })}
            </div>
          </div>
          <div className="border-t border-border-subtle p-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={!dueDate}
                aria-expanded={timeOpen}
                onClick={() => setTimeOpen((o) => !o)}
                className="flex min-h-11 md:min-h-0 flex-1 items-center justify-center gap-2 rounded-full border border-border-subtle bg-accent-soft px-3 py-2 text-body text-accent-text disabled:opacity-50"
              >
                <Icon name="clock" /> {dueTime ?? '23:59'}
              </button>
              {dueTime && (
                <button type="button" onClick={() => onChange(dueDate, null)} aria-label="Quitar la hora (fin del día)" className="inline-flex size-8 items-center justify-center rounded-full text-text-secondary hover:bg-bg-surface-hover">
                  <Icon name="close" />
                </button>
              )}
            </div>
            {!dueDate && <p className="mt-1.5 text-badge text-text-muted">Elige un día para poner una hora.</p>}
            {timeOpen && dueDate && (
              <div className="mt-2 rounded-md border border-border-subtle">
                <div className="flex items-center gap-2 border-b border-border-subtle p-2">
                  <label htmlFor="time-input" className="text-label-small text-text-secondary">Hora</label>
                  <input
                    id="time-input"
                    autoFocus
                    value={timeText}
                    onChange={(e) => setTimeText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault()
                        applyTime(timeText)
                      }
                    }}
                    aria-invalid={timeInvalid}
                    placeholder={dueTime ?? '23:59'}
                    className={`w-full rounded-sm border bg-bg-input px-2 py-1.5 text-body text-text-primary ${timeInvalid ? 'border-status-danger-strong' : 'border-accent-default'}`}
                  />
                </div>
                {timeInvalid && <p role="alert" className="px-3 pt-1.5 text-badge text-status-danger-text">Escribe una hora válida, por ejemplo 18:30.</p>}
                <div role="listbox" aria-label="Horas sugeridas" className="p-1">
                  {TIME_SUGGESTIONS.map((t) => (
                    <OptionRow key={t} selected={(dueTime ?? '23:59') === t} onClick={() => applyTime(t)} right={t === '23:59' ? 'fin del día' : undefined}>
                      {t}
                    </OptionRow>
                  ))}
                </div>
              </div>
            )}
          </div>
    </>
  )
}

export function DatePicker({
  dueDate,
  dueTime,
  today,
  busyDates,
  note,
  onChange,
}: {
  dueDate: string | null
  dueTime: string | null
  today: string
  busyDates: Set<string>
  note?: string
  onChange: (dueDate: string | null, dueTime: string | null) => void
}) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLButtonElement>(null)
  const close = () => setOpen(false)

  return (
    <PickerField
      label="Fecha"
      note={note}
      buttonRef={ref}
      open={open}
      onToggle={() => (open ? close() : setOpen(true))}
      icon={<Icon name="calendar" className="size-4 text-status-success-text" />}
      value={dueDate ? describeDueChoice(dueDate, dueTime) : <span className="text-text-muted">Sin fecha</span>}
    >
      {open && (
        <Popover anchor={ref} onClose={close} width={300} label="Elegir fecha y hora">
          <DateTimePanel dueDate={dueDate} dueTime={dueTime} today={today} busyDates={busyDates} onChange={onChange} onClose={close} />
        </Popover>
      )}
    </PickerField>
  )
}

// ---------------------------------------------------------------------------
// Selector sencillo de una lista corta (prioridad, estado, recordatorio).
// ---------------------------------------------------------------------------
export function ListPicker<T extends string>({
  label,
  options,
  value,
  icon,
  valueLabel,
  onChange,
  footer,
}: {
  label: string
  options: Array<{ id: T; label: string; hint?: string; dot?: string }>
  value: T
  icon: ReactNode
  valueLabel: ReactNode
  onChange: (id: T) => void
  footer?: ReactNode
}) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLButtonElement>(null)
  return (
    <PickerField label={label} buttonRef={ref} open={open} onToggle={() => setOpen((o) => !o)} icon={icon} value={valueLabel}>
      {open && (
        <Popover anchor={ref} onClose={() => setOpen(false)} width={270} label={label}>
          <div role="listbox" aria-label={label} className="p-1.5">
            {options.map((o) => (
              <OptionRow key={o.id} selected={o.id === value} onClick={() => { onChange(o.id); setOpen(false) }} right={o.hint}>
                {o.dot && <span className={`size-2 rounded-full ${o.dot}`} />}
                {o.label}
              </OptionRow>
            ))}
          </div>
          {footer && <p className="border-t border-border-subtle px-4 py-3 text-badge text-text-muted">{footer}</p>}
        </Popover>
      )}
    </PickerField>
  )
}

// ---------------------------------------------------------------------------
// Recordatorio de la tarea (pantallas 35 y 60): lista de presets y «Personalizado…».
// ---------------------------------------------------------------------------
// «Personalizado…» abre el MISMO selector de fecha y hora del campo Fecha, sin los atajos y con
// la cabecera «Avisarme el vie 11 dic · 20:00». Los presets y «Sin recordatorio» eligen y cierran.
export function ReminderPicker({
  value,
  general,
  today,
  dueDate,
  busyDates,
  error,
  onChange,
}: {
  value: ReminderValue
  general: string
  today: string
  // Fecha límite de la tarea: «Personalizado…» propone el día anterior.
  dueDate: string | null
  busyDates: Set<string>
  error?: string
  onChange: (value: ReminderValue) => void
}) {
  // 'menu' = lista de presets; 'custom' = día y hora exactos.
  const [view, setView] = useState<'closed' | 'menu' | 'custom'>('closed')
  const ref = useRef<HTMLButtonElement>(null)
  const close = () => setView('closed')

  const selectedId: ReminderChoice =
    value.kind === 'default' ? 'default' : value.kind === 'none' ? 'none' : value.kind === 'custom' ? 'custom'
    : value.minutes.join() === '60' ? 'hour' : value.minutes.join() === '1440' ? 'day' : value.minutes.join() === '2880' ? 'two-days' : 'default'

  function choose(id: ReminderChoice) {
    if (id === 'custom') {
      // Si ya era personalizado se conserva; si no, se propone el día anterior a las 20:00.
      if (value.kind !== 'custom') onChange(defaultCustomReminder(dueDate, today, (k) => addDays(k, -1)))
      setView('custom')
      return
    }
    onChange(
      id === 'default' ? { kind: 'default' }
      : id === 'none' ? { kind: 'none' }
      : { kind: 'offset', minutes: [...REMINDER_PRESETS[id === 'hour' ? 'hour' : id === 'day' ? 'day' : 'twoDays']] },
    )
    close()
  }

  return (
    <div>
      <PickerField
        label="Recordatorio"
        buttonRef={ref}
        open={view !== 'closed'}
        onToggle={() => setView((v) => (v === 'closed' ? 'menu' : 'closed'))}
        icon={<Icon name="bell" />}
        value={describeReminderValue(value, general)}
      >
        {view === 'menu' && (
          <Popover anchor={ref} onClose={close} width={270} label="Recordatorio">
            <div role="listbox" aria-label="Recordatorio" className="p-1.5">
              {REMINDER_OPTIONS.map((o) => (
                <OptionRow key={o.id} selected={o.id === selectedId} onClick={() => choose(o.id)} right={o.id === 'default' ? general : o.hint}>
                  {o.label}
                </OptionRow>
              ))}
            </div>
            <p className="border-t border-border-subtle px-4 py-3 text-badge text-text-muted">
              Solo cambia esta tarea. La regla general está en Configuración › Notificaciones.
              {PENDING.taskReminders && ' Por ahora se guarda solo en este navegador: el backend aún no lo recibe.'}
            </p>
          </Popover>
        )}
        {view === 'custom' && value.kind === 'custom' && (
          <Popover anchor={ref} onClose={close} width={300} label="Elegir día y hora del aviso">
            <DateTimePanel
              dueDate={value.date}
              dueTime={value.time}
              today={today}
              busyDates={busyDates}
              showShortcuts={false}
              header={describeCustomHeader(value.date, value.time)}
              onClose={close}
              // El panel trabaja con «hora o fin del día» (null = 23:59); aquí SIEMPRE hay hora.
              onChange={(date, time) => date && onChange({ kind: 'custom', date, time: time ?? '23:59' })}
            />
          </Popover>
        )}
      </PickerField>
      {error && (
        <p role="alert" className="-mt-1 pb-2 text-badge text-status-danger-text">
          {error}
        </p>
      )}
    </div>
  )
}
