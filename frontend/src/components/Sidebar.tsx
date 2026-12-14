import type { ReactNode } from 'react'
import type { ResolvedTheme } from '../theme/theme'
import type { Subject } from '../types'
import type { Scope } from '../viewTypes'
import { getSubjectDotClass } from '../utils/subjectPresets'
import { Icon, type IconName } from './Icon'
import { iconButtonClass, softButtonClass } from './ui'

// =============================================================================
// Sidebar — navegación principal y materias (barra lateral de Figma)
// =============================================================================
// Dos niveles, como en el diseño:
//   ESPACIO   las secciones de la app: Tareas y Moodle (con el contador de lo que
//             hay por revisar). Inicio, Documentos y Asistente IA llegan en otros hitos.
//   MATERIAS  las materias de las tareas; elegir una filtra la lista de Tareas.
// El filtro por prioridad y la ordenación pasaron a la barra de herramientas de
// Tareas (pantallas 03 y 04), y el calendario ya tiene su vista propia.
// -----------------------------------------------------------------------------

export type AppSection = 'tasks' | 'moodle' | 'settings'

export interface SidebarCounts {
  // Tareas pendientes en total.
  all: number
  // Tareas pendientes con `subjectId: null` («Sin materia»).
  noSubject: number
  bySubject: Record<string, number>
}

interface SidebarProps {
  section: AppSection
  onSelectSection: (section: 'tasks' | 'moodle') => void
  scope: Scope
  onSelectScope: (scope: Scope) => void
  counts: SidebarCounts
  // Avisos abiertos en Moodle › Revisión (0 = sin contador).
  moodleReviewCount: number
  subjects: Subject[]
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

// Compara dos filtros. No basta con `a === b`: son objetos distintos aunque
// tengan el mismo contenido, así que comparamos sus propiedades.
function isSameScope(a: Scope, b: Scope): boolean {
  if (a.type === 'subject' && b.type === 'subject') return a.id === b.id
  return a.type === b.type
}

function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="px-2.5 pb-1.5 flex items-center justify-between">
      <span className="text-overline uppercase text-text-muted">{children}</span>
      {action}
    </div>
  )
}

function CountBadge({ value, active = false }: { value: number; active?: boolean }) {
  if (value === 0) return null
  return <span className={`text-count ${active ? 'text-accent-text' : 'text-text-muted'}`}>{value}</span>
}

export function Sidebar({
  section,
  onSelectSection,
  scope,
  onSelectScope,
  counts,
  moodleReviewCount,
  subjects,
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
  function selectScope(next: Scope) {
    onSelectScope(next)
    onCloseMobile()
  }

  // Un elemento de navegación, activo o no. El activo se distingue por color Y por un
  // texto más grueso, no solo por color (accesibilidad).
  function itemClass(active: boolean): string {
    return `w-full flex items-center justify-between gap-2 px-2.5 min-h-11 md:min-h-9 rounded-full transition-colors ${
      active ? 'bg-accent-soft text-accent-text text-label-strong' : 'text-text-secondary text-label hover:bg-bg-surface-hover hover:text-text-primary'
    }`
  }

  const tasksActive = section === 'tasks' && scope.type === 'all'

  const nav: Array<{ id: 'tasks' | 'moodle'; label: string; icon: IconName; count: number; active: boolean }> = [
    { id: 'tasks', label: 'Tareas', icon: 'list', count: counts.all, active: tasksActive },
    { id: 'moodle', label: 'Moodle', icon: 'cap', count: moodleReviewCount, active: section === 'moodle' },
  ]

  const sidebarContent = (
    <div className="flex flex-col h-full bg-bg-sidebar border-r border-border-subtle text-text-secondary">
      {/* Marca de Figma: punto de acento + nombre. */}
      <div className="px-5 pt-5 pb-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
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

      <div className="px-4">
        <button
          type="button"
          onClick={() => {
            onOpenNewTask()
            onCloseMobile()
          }}
          className={`w-full justify-start ${softButtonClass}`}
        >
          <Icon name="plus" />
          Añadir tarea
          {/* <kbd> = tecla del teclado. Enseña el atajo sin obligar a usarlo. */}
          <kbd className="ml-auto hidden md:inline text-badge px-1.5 py-0.5 rounded-xs bg-bg-surface text-text-muted">N</kbd>
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-5 space-y-6" aria-label="Principal">
        <div className="space-y-0.5">
          <SectionTitle>Espacio</SectionTitle>
          {nav.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                if (item.id === 'tasks') onSelectScope({ type: 'all' })
                onSelectSection(item.id)
                onCloseMobile()
              }}
              className={itemClass(item.active)}
              aria-current={item.active ? 'page' : undefined}
            >
              <span className="flex items-center gap-2.5">
                <Icon name={item.icon} />
                {item.label}
              </span>
              <CountBadge value={item.count} active={item.active} />
            </button>
          ))}
        </div>

        <div>
          <SectionTitle
            action={
              <button type="button" onClick={onOpenNewSubject} className={iconButtonClass} title="Nueva materia" aria-label="Nueva materia">
                <Icon name="plus" />
              </button>
            }
          >
            Materias
          </SectionTitle>

          <div className="space-y-0.5">
            {subjects.length === 0 ? (
              <button type="button" onClick={onOpenNewSubject} className="w-full px-2.5 min-h-11 md:min-h-9 text-left text-body-small text-text-secondary hover:text-accent-text">
                + Crea tu primera materia
              </button>
            ) : (
              subjects.map((subject) => {
                const target: Scope = { type: 'subject', id: subject.id }
                const active = section === 'tasks' && isSameScope(scope, target)
                return (
                  <div key={subject.id} className={`group ${itemClass(active)} pr-1 pl-0`}>
                    <button
                      type="button"
                      onClick={() => {
                        selectScope(target)
                        onSelectSection('tasks')
                      }}
                      aria-current={active ? 'true' : undefined}
                      className="flex-1 flex items-center gap-2.5 min-w-0 pl-2.5 min-h-11 md:min-h-9 text-left rounded-full"
                    >
                      <span className={`size-2.5 rounded-full shrink-0 ${getSubjectDotClass(subject.color)}`} />
                      <span className="truncate">{subject.name}</span>
                    </button>
                    <div className="flex items-center">
                      <span className="group-hover:hidden group-focus-within:hidden pr-2">
                        <CountBadge value={counts.bySubject[subject.id] ?? 0} active={active} />
                      </span>
                      {/* Editar/borrar: visibles al pasar el ratón o con teclado. */}
                      <div className="hidden group-hover:flex group-focus-within:flex items-center">
                        <button type="button" onClick={() => onEditSubject(subject)} className={iconButtonClass} title="Editar materia" aria-label={`Editar ${subject.name}`}>
                          <svg className="size-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                          </svg>
                        </button>
                        <button type="button" onClick={() => onDeleteSubject(subject.id)} className={iconButtonClass} title="Eliminar materia" aria-label={`Eliminar ${subject.name}`}>
                          <Icon name="trash" className="size-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                )
              })
            )}
            {/* Pantalla 34: las tareas sin materia tienen su propio filtro. */}
            <button
              type="button"
              onClick={() => {
                selectScope({ type: 'noSubject' })
                onSelectSection('tasks')
              }}
              className={itemClass(section === 'tasks' && scope.type === 'noSubject')}
              aria-current={section === 'tasks' && scope.type === 'noSubject' ? 'true' : undefined}
            >
              <span className="flex items-center gap-2.5">
                <span className="size-2.5 rounded-full border border-dashed border-text-muted shrink-0" />
                Sin materia
              </span>
              <CountBadge value={counts.noSubject} active={section === 'tasks' && scope.type === 'noSubject'} />
            </button>
          </div>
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
