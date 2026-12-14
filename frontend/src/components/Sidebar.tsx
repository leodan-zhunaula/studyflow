import type { ReactNode } from 'react'
import type { ResolvedTheme } from '../theme/theme'
import type { Priority, Subject, Task } from '../types'
import type { Scope } from '../viewTypes'
import { getSubjectDotClass } from '../utils/subjectPresets'
import { MiniCalendar } from './MiniCalendar'
import { iconButtonClass, softButtonClass } from './ui'

// =============================================================================
// Sidebar — QUÉ tareas ver (filtros) + mini calendario
// =============================================================================
// Las secciones se separan con títulos y espacio (Gestalt: proximidad y región
// común): "Filtrar", "Materias", "Prioridad" y "Calendario". El CÓMO verlas
// (tablero, calendario, lista) está en la cabecera, no aquí.
// -----------------------------------------------------------------------------

export interface SidebarCounts {
  all: number
  // Tareas pendientes con `subjectId: null` («Sin materia»).
  noSubject: number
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
  // Pie del menú (Figma): engranaje de Configuración y luna/sol para cambiar
  // rápido entre claro y oscuro.
  settingsOpen: boolean
  onOpenSettings: () => void
  resolvedTheme: ResolvedTheme
  // Conexión con el servidor: null = comprobando, true = conectado, false = sin conexión.
  serverOnline: boolean | null
  onToggleTheme: () => void
}

const PRIORITY_ITEMS: Array<{ priority: Priority; label: string; dot: string }> = [
  { priority: 'high', label: 'Alta', dot: 'bg-priority-high' },
  { priority: 'medium', label: 'Media', dot: 'bg-status-warning' },
  { priority: 'low', label: 'Baja', dot: 'bg-text-muted' },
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
      <span className="text-overline uppercase text-text-muted">{children}</span>
      {action}
    </div>
  )
}

function CountBadge({ value }: { value: number }) {
  if (value === 0) return null
  return <span className="text-count text-text-muted">{value}</span>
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
  settingsOpen,
  onOpenSettings,
  resolvedTheme,
  serverOnline,
  onToggleTheme,
}: SidebarProps) {
  function select(next: Scope) {
    onSelectScope(next)
    onCloseMobile()
  }

  // Clases de un elemento de navegación, activo o no. El activo se distingue
  // por color Y por un texto más grueso, no solo por color (accesibilidad).
  function itemClass(active: boolean): string {
    return `w-full flex items-center justify-between gap-2 px-2.5 min-h-11 md:min-h-9 rounded-full transition-colors ${
      active
        ? 'bg-accent-soft text-accent-text text-label-strong'
        : 'text-text-secondary text-label hover:bg-bg-surface-hover hover:text-text-primary'
    }`
  }

  const sidebarContent = (
    <div className="flex flex-col h-full bg-bg-sidebar border-r border-border-subtle text-text-secondary">
      {/* Marca */}
      <div className="px-5 pt-5 pb-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          {/* Marca de Figma: punto de acento + nombre. */}
          <span className="size-2.5 rounded-full bg-accent-default" aria-hidden="true" />
          <h1 className="text-label-strong text-text-primary">StudyFlow</h1>
        </div>

        {isOpenMobile && (
          <button type="button" onClick={onCloseMobile} className={`md:hidden ${iconButtonClass}`} aria-label="Cerrar menú">
            <svg className="size-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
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
          // Sin conexión no se puede crear (no se guardaría): pantalla 51.
          disabled={serverOnline === false}
          className={`w-full justify-start ${softButtonClass}`}
        >
          <svg className="size-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
          </svg>
          Añadir tarea
          {/* <kbd> = tecla del teclado. Enseña el atajo sin obligar a usarlo. */}
          <kbd className="ml-auto hidden md:inline text-badge px-1.5 py-0.5 rounded-xs bg-bg-surface text-text-muted">N</kbd>
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-5 space-y-6" aria-label="Filtros">
        <div className="space-y-0.5">
          <SectionTitle>Filtrar</SectionTitle>
          <button type="button" onClick={() => select({ type: 'all' })} className={itemClass(scope.type === 'all')} aria-current={scope.type === 'all' ? 'true' : undefined}>
            <span className="flex items-center gap-2.5">
              <svg className="size-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h10" />
              </svg>
              Todas las tareas
            </span>
            <CountBadge value={counts.all} />
          </button>
          {/* Pantalla 34: las tareas sin materia tienen su propio filtro. */}
          <button type="button" onClick={() => select({ type: 'noSubject' })} className={itemClass(scope.type === 'noSubject')} aria-current={scope.type === 'noSubject' ? 'true' : undefined}>
            <span className="flex items-center gap-2.5">
              <span className="size-2.5 rounded-full border border-dashed border-text-muted shrink-0" />
              Sin materia
            </span>
            <CountBadge value={counts.noSubject} />
          </button>
        </div>

        <div>
          <SectionTitle
            action={
              <button type="button" onClick={onOpenNewSubject} className={iconButtonClass} title="Nueva materia" aria-label="Nueva materia">
                <svg className="size-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
                </svg>
              </button>
            }
          >
            Materias
          </SectionTitle>

          <div className="space-y-0.5">
            {subjects.length === 0 ? (
              <button type="button" onClick={onOpenNewSubject} className="w-full px-3 min-h-11 md:min-h-10 text-left text-body-small text-text-secondary hover:text-accent-text">
                + Crea tu primera materia
              </button>
            ) : (
              subjects.map((subject) => {
                const target: Scope = { type: 'subject', id: subject.id }
                const active = isSameScope(scope, target)
                return (
                  <div key={subject.id} className={`group ${itemClass(active)} pr-1 pl-0`}>
                    <button
                      type="button"
                      onClick={() => select(target)}
                      aria-current={active ? 'true' : undefined}
                      className="flex-1 flex items-center gap-2.5 min-w-0 pl-3 min-h-11 md:min-h-10 text-left rounded-full"
                    >
                      <span className={`size-2.5 rounded-full shrink-0 ${getSubjectDotClass(subject.color)}`} />
                      <span className="truncate">{subject.name}</span>
                    </button>
                    <div className="flex items-center">
                      <span className="group-hover:hidden group-focus-within:hidden pr-2">
                        <CountBadge value={counts.bySubject[subject.id] ?? 0} />
                      </span>
                      {/* Editar/borrar: visibles al pasar el ratón o con teclado. */}
                      <div className="hidden group-hover:flex group-focus-within:flex items-center">
                        <button type="button" onClick={() => onEditSubject(subject)} className={iconButtonClass} title="Editar materia" aria-label={`Editar ${subject.name}`}>
                          <svg className="size-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                          </svg>
                        </button>
                        <button type="button" onClick={() => onDeleteSubject(subject.id)} className={iconButtonClass} title="Eliminar materia" aria-label={`Eliminar ${subject.name}`}>
                          <svg className="size-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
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
                    <span className={`size-2 rounded-full ${item.dot}`} />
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

      <div className="px-5 py-4 border-t border-border-subtle flex items-center gap-3">
        <div className="size-8 rounded-full bg-accent-soft flex items-center justify-center text-count text-accent-text">LE</div>
        <div className="min-w-0">
          <p className="text-annotation text-text-primary truncate">Workspace de Leo</p>
          {/* Antes decía «API conectada» SIEMPRE, aunque el servidor estuviera
              apagado (auditoría, pantalla 51). Ahora refleja el estado real. */}
          <p className="text-badge text-text-muted flex items-center gap-1.5" data-testid="server-status">
            <span
              className={`size-1.5 rounded-full ${
                serverOnline === false ? 'bg-status-danger' : serverOnline ? 'bg-status-success' : 'bg-text-muted'
              }`}
              aria-hidden="true"
            />
            {serverOnline === false ? 'Sin conexión con el servidor' : serverOnline ? 'API conectada' : 'Comprobando conexión…'}
          </p>
        </div>
        <div className="ml-auto flex items-center">
          <button
            type="button"
            onClick={() => {
              onOpenSettings()
              onCloseMobile()
            }}
            aria-label="Configuración"
            aria-pressed={settingsOpen}
            title="Configuración"
            className={`${iconButtonClass} ${settingsOpen ? 'bg-accent-soft text-accent-text' : ''}`}
          >
            <svg className="size-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
            </svg>
          </button>
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={resolvedTheme === 'dark' ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro'}
            title={resolvedTheme === 'dark' ? 'Tema claro' : 'Tema oscuro'}
            className={iconButtonClass}
          >
            <svg className="size-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d={resolvedTheme === 'dark' ? 'M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z' : 'M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z'}
              />
            </svg>
          </button>
        </div>
      </div>
    </div>
  )

  return (
    <>
      <aside className="hidden md:block w-72 shrink-0 h-screen sticky top-0 z-20">{sidebarContent}</aside>

      {isOpenMobile && (
        <div className="md:hidden fixed inset-0 z-50 flex">
          <div className="fixed inset-0 bg-overlay-backdrop" onClick={onCloseMobile} />
          <div className="relative w-72 max-w-[85vw] h-full shadow-md">{sidebarContent}</div>
        </div>
      )}
    </>
  )
}
