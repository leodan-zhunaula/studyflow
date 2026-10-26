import type { ReactNode } from 'react'
import type { Priority, Subject, Task } from '../types'
import type { Scope } from '../viewTypes'
import { getSubjectDotClass } from '../utils/subjectPresets'
import { MiniCalendar } from './MiniCalendar'

// =============================================================================
// Sidebar — QUÉ tareas ver (filtros) + mini calendario
// =============================================================================
// Las secciones se separan con títulos y espacio (Gestalt: proximidad y región
// común): "Filtrar", "Materias", "Prioridad" y "Calendario". El CÓMO verlas
// (tablero, calendario, lista) está en la cabecera, no aquí.
// -----------------------------------------------------------------------------

export interface SidebarCounts {
  all: number
  bySubject: Record<string, number>
  byPriority: Record<Priority, number>
}

interface SidebarProps {
  scope: Scope
  onSelectScope: (scope: Scope) => void
  counts: SidebarCounts
  subjects: Subject[]
  tasks: Task[]
  today: string
  selectedDate: string
  onSelectDate: (date: string) => void
  onOpenNewTask: () => void
  onOpenNewSubject: () => void
  onEditSubject: (subject: Subject) => void
  onDeleteSubject: (id: string) => void
  isOpenMobile: boolean
  onCloseMobile: () => void
}

const PRIORITY_ITEMS: Array<{ priority: Priority; label: string; dot: string }> = [
  { priority: 'high', label: 'Alta', dot: 'bg-rose-400' },
  { priority: 'medium', label: 'Media', dot: 'bg-amber-400' },
  { priority: 'low', label: 'Baja', dot: 'bg-slate-400' },
]

// Compara dos filtros. No basta con `a === b`: son objetos distintos aunque
// tengan el mismo contenido, así que comparamos sus propiedades.
function isSameScope(a: Scope, b: Scope): boolean {
  if (a.type === 'subject' && b.type === 'subject') return a.id === b.id
  if (a.type === 'priority' && b.type === 'priority') return a.priority === b.priority
  return a.type === b.type
}

function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="px-3 pb-2 flex items-center justify-between">
      <span className="label-mono text-slate-500">{children}</span>
      {action}
    </div>
  )
}

function CountBadge({ value }: { value: number }) {
  if (value === 0) return null
  return <span className="font-mono text-[11px] text-slate-500">{value}</span>
}

export function Sidebar({
  scope,
  onSelectScope,
  counts,
  subjects,
  tasks,
  today,
  selectedDate,
  onSelectDate,
  onOpenNewTask,
  onOpenNewSubject,
  onEditSubject,
  onDeleteSubject,
  isOpenMobile,
  onCloseMobile,
}: SidebarProps) {
  function select(next: Scope) {
    onSelectScope(next)
    onCloseMobile()
  }

  // Clases de un elemento de navegación, activo o no. El activo se distingue
  // por color Y por una barra lateral, no solo por color (accesibilidad).
  function itemClass(active: boolean): string {
    return `w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-sm transition-all ${
      active
        ? 'bg-white/[0.07] text-white shadow-[inset_2px_0_0_0_rgb(34,211,238)]'
        : 'text-slate-400 hover:bg-white/[0.04] hover:text-white'
    }`
  }

  const sidebarContent = (
    <div className="flex flex-col h-full bg-ink-800/70 backdrop-blur-2xl border-r border-white/[0.06] text-slate-300">
      {/* Marca */}
      <div className="px-5 pt-5 pb-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-blue-600 via-sky-500 to-cyan-400 flex items-center justify-center shadow-lg shadow-blue-500/25 ring-1 ring-white/20">
            <svg className="w-5 h-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
            </svg>
          </div>
          <div>
            <h1 className="text-base font-semibold tracking-[-0.02em] text-white">StudyFlow</h1>
            <p className="label-mono text-slate-500 text-[9.5px]!">Organizador de estudio</p>
          </div>
        </div>

        {isOpenMobile && (
          <button
            type="button"
            onClick={onCloseMobile}
            className="md:hidden p-1.5 rounded-full text-slate-400 hover:text-white hover:bg-white/10"
            aria-label="Cerrar menú"
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        )}
      </div>

      {/* Acción principal: la más visible de la pantalla (jerarquía visual) */}
      <div className="px-4">
        <button
          type="button"
          onClick={() => {
            onOpenNewTask()
            onCloseMobile()
          }}
          className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-full text-sm font-semibold text-white bg-gradient-to-r from-blue-600 via-sky-600 to-cyan-500 shadow-lg shadow-blue-500/25 hover:brightness-110 active:scale-[0.98] transition-all border border-white/20"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
          </svg>
          Nueva tarea
          {/* <kbd> = tecla del teclado. Enseña el atajo sin obligar a usarlo. */}
          <kbd className="hidden md:inline font-mono text-[10px] px-1.5 py-0.5 rounded bg-white/20 border border-white/25">N</kbd>
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-5 space-y-6" aria-label="Filtros">
        <div>
          <SectionTitle>Filtrar</SectionTitle>
          <button type="button" onClick={() => select({ type: 'all' })} className={itemClass(scope.type === 'all')} aria-current={scope.type === 'all' ? 'true' : undefined}>
            <span className="flex items-center gap-2.5">
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h10" />
              </svg>
              Todas las tareas
            </span>
            <CountBadge value={counts.all} />
          </button>
        </div>

        <div>
          <SectionTitle
            action={
              <button
                type="button"
                onClick={onOpenNewSubject}
                className="p-1 rounded-full text-slate-500 hover:text-cyan-300 hover:bg-white/[0.06] transition-colors"
                title="Nueva materia"
                aria-label="Nueva materia"
              >
                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
                </svg>
              </button>
            }
          >
            Materias
          </SectionTitle>

          <div className="space-y-0.5">
            {subjects.length === 0 ? (
              <button type="button" onClick={onOpenNewSubject} className="w-full px-3 py-2 text-left text-xs text-slate-500 hover:text-cyan-300">
                + Crea tu primera materia
              </button>
            ) : (
              subjects.map((subject) => {
                const target: Scope = { type: 'subject', id: subject.id }
                const active = isSameScope(scope, target)
                return (
                  <div key={subject.id} className={`group ${itemClass(active)} p-0!`}>
                    <button
                      type="button"
                      onClick={() => select(target)}
                      aria-current={active ? 'true' : undefined}
                      className="flex-1 flex items-center gap-2.5 min-w-0 pl-3 py-2 text-left"
                    >
                      <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${getSubjectDotClass(subject.color)}`} />
                      <span className="truncate">{subject.name}</span>
                    </button>
                    <div className="flex items-center gap-0.5 pr-2">
                      <span className="group-hover:hidden group-focus-within:hidden">
                        <CountBadge value={counts.bySubject[subject.id] ?? 0} />
                      </span>
                      {/* Editar/borrar: visibles al pasar el ratón o con teclado. */}
                      <div className="hidden group-hover:flex group-focus-within:flex items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => onEditSubject(subject)}
                          className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-white/10"
                          title="Editar materia"
                          aria-label={`Editar ${subject.name}`}
                        >
                          <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                          </svg>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteSubject(subject.id)}
                          className="p-1 rounded-md text-slate-400 hover:text-rose-400 hover:bg-rose-500/10"
                          title="Eliminar materia"
                          aria-label={`Eliminar ${subject.name}`}
                        >
                          <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                          </svg>
                        </button>
                      </div>
                    </div>
                  </div>
                )
              })
            )}
          </div>
        </div>

        <div>
          <SectionTitle>Prioridad</SectionTitle>
          <div className="space-y-0.5">
            {PRIORITY_ITEMS.map((item) => {
              const target: Scope = { type: 'priority', priority: item.priority }
              const active = isSameScope(scope, target)
              return (
                <button key={item.priority} type="button" onClick={() => select(target)} className={itemClass(active)} aria-current={active ? 'true' : undefined}>
                  <span className="flex items-center gap-2.5">
                    <span className={`w-2 h-2 rounded-full ${item.dot}`} />
                    {item.label}
                  </span>
                  <CountBadge value={counts.byPriority[item.priority]} />
                </button>
              )
            })}
          </div>
        </div>

        <div>
          <SectionTitle>Calendario</SectionTitle>
          <MiniCalendar
            tasks={tasks}
            today={today}
            selectedDate={selectedDate}
            onSelectDate={(date) => {
              onSelectDate(date)
              onCloseMobile()
            }}
          />
        </div>
      </nav>

      <div className="px-5 py-4 border-t border-white/[0.06] flex items-center gap-3">
        <div className="w-8 h-8 rounded-full bg-gradient-to-br from-cyan-500 to-blue-700 flex items-center justify-center text-xs font-semibold text-white">
          LE
        </div>
        <div className="min-w-0">
          <p className="text-xs font-medium text-slate-200 truncate">Workspace de Leo</p>
          <p className="font-mono text-[10px] text-cyan-400/80 flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
            API en memoria
          </p>
        </div>
      </div>
    </div>
  )

  return (
    <>
      <aside className="hidden md:block w-72 shrink-0 h-screen sticky top-0 z-20">{sidebarContent}</aside>

      {isOpenMobile && (
        <div className="md:hidden fixed inset-0 z-50 flex">
          <div className="fixed inset-0 bg-ink-950/80 backdrop-blur-sm" onClick={onCloseMobile} />
          <div className="relative w-72 max-w-[85vw] h-full shadow-2xl">{sidebarContent}</div>
        </div>
      )}
    </>
  )
}
