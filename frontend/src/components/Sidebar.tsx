import type { Priority, Subject } from '../types'

export type ViewType =
  | 'inbox'
  | 'today'
  | 'upcoming'
  | 'overdue'
  | 'completed'
  | { type: 'subject'; id: string }
  | { type: 'priority'; priority: Priority }

interface ViewCounts {
  inbox: number
  today: number
  upcoming: number
  overdue: number
  completed: number
  bySubject: Record<string, number>
  byPriority: Record<Priority, number>
}

interface SidebarProps {
  currentView: ViewType
  onSelectView: (view: ViewType) => void
  counts: ViewCounts
  subjects: Subject[]
  onOpenNewTask: () => void
  onOpenNewSubject: () => void
  onEditSubject: (subject: Subject) => void
  onDeleteSubject: (id: string) => void
  isOpenMobile: boolean
  onCloseMobile: () => void
}

export function Sidebar({
  currentView,
  onSelectView,
  counts,
  subjects,
  onOpenNewTask,
  onOpenNewSubject,
  onEditSubject,
  onDeleteSubject,
  isOpenMobile,
  onCloseMobile,
}: SidebarProps) {
  function isViewActive(view: ViewType): boolean {
    if (typeof view === 'string' && typeof currentView === 'string') {
      return view === currentView
    }
    if (typeof view === 'object' && typeof currentView === 'object') {
      if ('id' in view && 'id' in currentView) return view.id === currentView.id
      if ('priority' in view && 'priority' in currentView) return view.priority === currentView.priority
    }
    return false
  }

  const navItems: Array<{ id: ViewType; label: string; count: number; icon: React.ReactNode; badgeClass?: string }> = [
    {
      id: 'inbox',
      label: 'Bandeja de entrada',
      count: counts.inbox,
      icon: (
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M20 13V6a2 2 0 00-2-2H6a2 2 0 00-2 2v7m16 0v5a2 2 0 01-2 2H6a2 2 0 01-2-2v-5m16 0h-2.586a1 1 0 00-.707.293l-2.414 2.414a1 1 0 01-.707.293h-3.172a1 1 0 01-.707-.293l-2.414-2.414A1 1 0 006.586 13H4" />
        </svg>
      ),
    },
    {
      id: 'today',
      label: 'Hoy',
      count: counts.today,
      icon: (
        <svg className="w-4 h-4 text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
        </svg>
      ),
      badgeClass: counts.today > 0 ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30' : undefined,
    },
    {
      id: 'upcoming',
      label: 'Próximas',
      count: counts.upcoming,
      icon: (
        <svg className="w-4 h-4 text-sky-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
      ),
    },
    {
      id: 'overdue',
      label: 'Vencidas',
      count: counts.overdue,
      icon: (
        <svg className="w-4 h-4 text-rose-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
        </svg>
      ),
      badgeClass: counts.overdue > 0 ? 'bg-rose-500/20 text-rose-300 border-rose-500/40 font-semibold' : undefined,
    },
    {
      id: 'completed',
      label: 'Completadas',
      count: counts.completed,
      icon: (
        <svg className="w-4 h-4 text-blue-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
      ),
    },
  ]

  const sidebarContent = (
    <div className="flex flex-col h-full bg-slate-900/65 backdrop-blur-2xl border-r border-white/[0.08] text-slate-300">
      {/* Brand Header */}
      <div className="p-5 pb-4 border-b border-white/[0.06] flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-blue-600 via-sky-500 to-cyan-400 flex items-center justify-center shadow-lg shadow-blue-500/25 ring-1 ring-white/20">
            <svg className="w-5 h-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
            </svg>
          </div>
          <div>
            <h1 className="text-base font-bold text-white tracking-tight flex items-center gap-2">
              StudyFlow
              <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-blue-500/20 text-blue-300 border border-blue-500/30">
                PRO
              </span>
            </h1>
            <p className="text-[11px] text-slate-400">Organizador Personal</p>
          </div>
        </div>

        {/* Mobile close button */}
        {isOpenMobile && (
          <button
            type="button"
            onClick={onCloseMobile}
            className="md:hidden p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
            aria-label="Cerrar barra lateral"
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        )}
      </div>

      {/* Main Action: New Task */}
      <div className="px-4 pt-4">
        <button
          type="button"
          onClick={() => {
            onOpenNewTask()
            onCloseMobile()
          }}
          className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-sm font-semibold text-white bg-gradient-to-r from-blue-600 via-sky-600 to-cyan-500 shadow-md shadow-blue-500/20 hover:shadow-blue-500/35 hover:brightness-105 active:scale-[0.99] transition-all cursor-pointer border border-white/20"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
          </svg>
          Añadir tarea
        </button>
      </div>

      {/* Navigation Scrollable Area */}
      <div className="flex-1 overflow-y-auto px-3 py-4 space-y-6 scrollbar-thin scrollbar-thumb-slate-700">
        {/* Core Views */}
        <div className="space-y-1">
          {navItems.map((item) => {
            const active = isViewActive(item.id)
            return (
              <button
                key={typeof item.id === 'string' ? item.id : 'view'}
                type="button"
                onClick={() => {
                  onSelectView(item.id)
                  onCloseMobile()
                }}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium transition-all ${
                  active
                    ? 'bg-blue-500/15 text-white border border-blue-500/30 shadow-sm shadow-blue-500/10'
                    : 'text-slate-300 hover:bg-white/[0.06] hover:text-white'
                }`}
              >
                <div className="flex items-center gap-3">
                  <span className={active ? 'text-blue-400' : 'text-slate-400'}>{item.icon}</span>
                  <span>{item.label}</span>
                </div>
                {item.count > 0 && (
                  <span
                    className={`text-[11px] px-2 py-0.5 rounded-full border ${
                      item.badgeClass ?? 'bg-white/[0.05] border-white/10 text-slate-400'
                    }`}
                  >
                    {item.count}
                  </span>
                )}
              </button>
            )
          })}
        </div>

        {/* Labels / Subjects Section */}
        <div>
          <div className="px-3 pb-2 flex items-center justify-between">
            <span className="text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
              Etiquetas / Materias
            </span>
            <button
              type="button"
              onClick={onOpenNewSubject}
              className="p-1 rounded-md text-slate-400 hover:text-cyan-300 hover:bg-white/[0.06] transition-colors"
              title="Nueva etiqueta"
              aria-label="Nueva etiqueta"
            >
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
              </svg>
            </button>
          </div>

          <div className="space-y-1">
            {subjects.length === 0 ? (
              <p className="px-3 py-2 text-xs text-slate-500 italic">No hay etiquetas creadas.</p>
            ) : (
              subjects.map((subject) => {
                const targetView: ViewType = { type: 'subject', id: subject.id }
                const active = isViewActive(targetView)
                const count = counts.bySubject[subject.id] ?? 0

                return (
                  <div
                    key={subject.id}
                    className={`group flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium transition-all ${
                      active
                        ? 'bg-blue-500/15 text-white border border-blue-500/30'
                        : 'text-slate-300 hover:bg-white/[0.06] hover:text-white'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onSelectView(targetView)
                        onCloseMobile()
                      }}
                      className="flex-1 flex items-center gap-2.5 text-left min-w-0"
                    >
                      <span className="w-2.5 h-2.5 rounded-full bg-cyan-400/90 shadow-[0_0_8px_rgba(6,182,212,0.6)] shrink-0" />
                      <span className="truncate">{subject.name}</span>
                    </button>

                    <div className="flex items-center gap-1">
                      {count > 0 && (
                        <span className="text-[11px] px-2 py-0.2 rounded-full bg-white/[0.05] border border-white/10 text-slate-400">
                          {count}
                        </span>
                      )}

                      {/* Subject action menu (Edit/Delete) on hover */}
                      <div className="hidden group-hover:flex items-center gap-0.5 ml-1">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            onEditSubject(subject)
                          }}
                          className="p-1 rounded text-slate-400 hover:text-white hover:bg-white/10"
                          title="Editar etiqueta"
                        >
                          <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                          </svg>
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            onDeleteSubject(subject.id)
                          }}
                          className="p-1 rounded text-slate-400 hover:text-rose-400 hover:bg-rose-500/10"
                          title="Eliminar etiqueta"
                        >
                          <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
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

        {/* Priority quick filters */}
        <div>
          <div className="px-3 pb-2">
            <span className="text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
              Prioridades
            </span>
          </div>
          <div className="space-y-1">
            {(
              [
                { priority: 'high', label: 'Alta', colorDot: 'bg-rose-500', count: counts.byPriority.high },
                { priority: 'medium', label: 'Media', colorDot: 'bg-amber-500', count: counts.byPriority.medium },
                { priority: 'low', label: 'Baja', colorDot: 'bg-slate-400', count: counts.byPriority.low },
              ] as const
            ).map((item) => {
              const targetView: ViewType = { type: 'priority', priority: item.priority }
              const active = isViewActive(targetView)

              return (
                <button
                  key={item.priority}
                  type="button"
                  onClick={() => {
                    onSelectView(targetView)
                    onCloseMobile()
                  }}
                  className={`w-full flex items-center justify-between px-3 py-1.5 rounded-xl text-xs font-medium transition-all ${
                    active
                      ? 'bg-blue-500/15 text-white border border-blue-500/30'
                      : 'text-slate-300 hover:bg-white/[0.06] hover:text-white'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <span className={`w-2 h-2 rounded-full ${item.colorDot}`} />
                    <span>Prioridad {item.label}</span>
                  </div>
                  {item.count > 0 && (
                    <span className="text-[11px] px-2 py-0.2 rounded-full bg-white/[0.05] border border-white/10 text-slate-400">
                      {item.count}
                    </span>
                  )}
                </button>
              )
            })}
          </div>
        </div>
      </div>

      {/* Footer Profile / Workspace Status */}
      <div className="p-4 border-t border-white/[0.06] bg-slate-950/40">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-full bg-gradient-to-br from-cyan-500 to-blue-700 flex items-center justify-center text-xs font-bold text-white shadow-md">
            LE
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-slate-200 truncate">Workspace de Leo</p>
            <p className="text-[10px] text-cyan-400 font-mono">Modo: API en Memoria</p>
          </div>
        </div>
      </div>
    </div>
  )

  return (
    <>
      {/* Desktop Sidebar (fixed width) */}
      <aside className="hidden md:block w-72 shrink-0 h-screen sticky top-0 z-20">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer (modal backdrop) */}
      {isOpenMobile && (
        <div className="md:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm transition-opacity"
            onClick={onCloseMobile}
          />
          <div className="relative w-72 max-w-[85vw] h-full shadow-2xl z-10">
            {sidebarContent}
          </div>
        </div>
      )}
    </>
  )
}
