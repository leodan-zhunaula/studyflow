import { useEffect, useMemo, useState } from 'react'
import type { ApiResult } from './api/client'
import { CalendarView } from './components/CalendarView'
import { KanbanBoard } from './components/KanbanBoard'
import { Modal } from './components/Modal'
import { MoodleSyncPage } from './components/MoodleSyncPage'
import { Sidebar } from './components/Sidebar'
import type { SidebarCounts } from './components/Sidebar'
import { StatsBar } from './components/StatsBar'
import type { TaskStats } from './components/StatsBar'
import { SubjectModal } from './components/SubjectModal'
import { DeleteSubjectModal, type ReassignTarget } from './components/DeleteSubjectModal'
import { TaskDetailModal } from './components/TaskDetailModal'
import { TaskForm } from './components/TaskForm'
import { TaskList } from './components/TaskList'
import { ViewSwitcher } from './components/ViewSwitcher'
import { useSubjects } from './hooks/useSubjects'
import { useTasks } from './hooks/useTasks'
import type { Priority, Subject, Task, TaskFormValues } from './types'
import type { DisplayMode, ListFilter, MonthCursor, Scope, SortOption } from './viewTypes'
import { PRIORITY_LABELS } from './viewTypes'
import { getColumnId, getDefaultDueDate, getTaskMove } from './utils/board'
import type { BoardColumnId } from './utils/board'
import { formatLongDate, getTodayString, parseDateKey } from './utils/date'
import { err } from './utils/result'

// =============================================================================
// App — el "director de orquesta"
// =============================================================================
// App guarda el estado compartido (qué filtro, qué vista, qué modal está
// abierto) y se lo pasa a los componentes por props. Los componentes no se
// hablan entre sí: avisan a App con funciones (onSelectScope, onMove...) y App
// decide. Así el flujo de datos va siempre en una dirección: de arriba abajo.
// -----------------------------------------------------------------------------

const LIST_TABS: Array<{ filter: ListFilter; label: string; empty: string }> = [
  { filter: 'pending', label: 'Pendientes', empty: 'No tienes tareas pendientes. Buen momento para planificar la semana.' },
  { filter: 'today', label: 'Hoy', empty: 'Nada vence hoy.' },
  { filter: 'upcoming', label: 'Próximas', empty: 'No hay tareas programadas para los próximos días.' },
  { filter: 'overdue', label: 'Vencidas', empty: 'Ninguna tarea vencida. Vas al día.' },
  { filter: 'completed', label: 'Completadas', empty: 'Aún no has completado tareas en este filtro.' },
]

const VIEW_HINTS: Record<DisplayMode, string> = {
  board: 'Arrastra las tarjetas entre columnas para reprogramarlas o completarlas.',
  calendar: 'Elige un día para ver sus tareas o añadir una nueva con esa fecha.',
  list: 'Tus tareas en una lista, filtradas por estado.',
  moodle: 'Importa las actividades de tu calendario de Moodle al tablero.',
}

const PRIORITY_WEIGHTS: Record<Priority, number> = { high: 3, medium: 2, low: 1 }

function matchesListFilter(task: Task, filter: ListFilter, today: string): boolean {
  if (filter === 'pending') return !task.completed
  // Las demás pestañas equivalen exactamente a una columna del tablero.
  return getColumnId(task, today) === filter
}

function monthOf(dateKey: string): MonthCursor {
  const date = parseDateKey(dateKey)
  return { year: date.getFullYear(), month: date.getMonth() }
}

// ¿Está el usuario escribiendo? Entonces la tecla "n" es texto, no un atajo.
function isTypingTarget(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
  )
}

export default function App() {
  const {
    tasks,
    loading,
    error,
    addTask,
    updateTask,
    toggleCompleted,
    deleteTask,
    reassignSubject,
    reload: reloadTasks,
  } = useTasks()
  const {
    subjects,
    loading: subjectsLoading,
    error: subjectsError,
    addSubject,
    updateSubject,
    deleteSubject,
    reload: reloadSubjects,
  } = useSubjects()

  // Se recalcula en cada render: si la app sigue abierta pasada la medianoche,
  // la siguiente interacción ya usa el día nuevo.
  const today = getTodayString()

  // --- Estado de la interfaz ---
  const [displayMode, setDisplayMode] = useState<DisplayMode>('board')
  const [scope, setScope] = useState<Scope>({ type: 'all' })
  const [listFilter, setListFilter] = useState<ListFilter>('pending')
  const [searchQuery, setSearchQuery] = useState('')
  const [sortBy, setSortBy] = useState<SortOption>('dueDate')
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false)
  const [selectedDate, setSelectedDate] = useState(today)
  const [calendarMonth, setCalendarMonth] = useState<MonthCursor>(() => monthOf(today))

  // --- Modales ---
  // null = cerrado. Si tiene valor, el modal de "nueva tarea" está abierto y
  // `dueDate` es la fecha con la que nace (según desde dónde se abrió).
  const [createDraft, setCreateDraft] = useState<{ dueDate: string | null } | null>(null)
  const [editingTask, setEditingTask] = useState<Task | null>(null)
  // Tarea cuyo detalle se está viendo. Guardamos solo su id y buscamos la tarea
  // en `tasks` en cada render: así la ventana siempre muestra la versión actual
  // (y se cierra sola si la tarea desaparece).
  const [viewingTaskId, setViewingTaskId] = useState<string | null>(null)
  const viewingTask = tasks.find((t) => t.id === viewingTaskId) ?? null
  const [isSubjectModalOpen, setIsSubjectModalOpen] = useState(false)
  const [subjectToEdit, setSubjectToEdit] = useState<Subject | null>(null)
  // Materia con tareas que el usuario intentó borrar (abre el aviso de reasignar).
  const [subjectToDelete, setSubjectToDelete] = useState<Subject | null>(null)

  const anyModalOpen =
    createDraft !== null || editingTask !== null || viewingTask !== null || isSubjectModalOpen || subjectToDelete !== null

  // --- Atajo de teclado: "N" = nueva tarea ---
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (anyModalOpen || event.ctrlKey || event.metaKey || event.altKey) return
      if (event.key.toLowerCase() !== 'n' || isTypingTarget(event.target)) return
      event.preventDefault()
      setCreateDraft({ dueDate: null })
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [anyModalOpen])

  // --- Filtrado ---
  // useMemo guarda el resultado y solo lo recalcula si cambia algo de la lista
  // de dependencias. Evita repetir el filtrado en renders que no lo necesitan.
  const scopedTasks = useMemo(
    () =>
      tasks.filter((task) => {
        if (scope.type === 'subject') return task.subjectId === scope.id
        if (scope.type === 'priority') return task.priority === scope.priority
        return true
      }),
    [tasks, scope],
  )

  // Búsqueda + ordenación sobre lo anterior. Es lo que ven TODAS las vistas.
  const visibleTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return scopedTasks
      .filter((task) => !q || task.title.toLowerCase().includes(q) || task.description.toLowerCase().includes(q))
      .sort((a, b) => {
        if (sortBy === 'dueDate') {
          if (a.dueDate === b.dueDate) return 0
          if (!a.dueDate) return 1
          if (!b.dueDate) return -1
          return a.dueDate.localeCompare(b.dueDate)
        }
        if (sortBy === 'priority') return PRIORITY_WEIGHTS[b.priority] - PRIORITY_WEIGHTS[a.priority]
        if (sortBy === 'title') return a.title.localeCompare(b.title)
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      })
  }, [scopedTasks, searchQuery, sortBy])

  const listTasks = useMemo(
    () => visibleTasks.filter((task) => matchesListFilter(task, listFilter, today)),
    [visibleTasks, listFilter, today],
  )

  // --- Contadores ---
  const sidebarCounts = useMemo<SidebarCounts>(() => {
    const counts: SidebarCounts = { all: 0, bySubject: {}, byPriority: { high: 0, medium: 0, low: 0 } }
    for (const task of tasks) {
      if (task.completed) continue
      counts.all++
      counts.bySubject[task.subjectId] = (counts.bySubject[task.subjectId] ?? 0) + 1
      counts.byPriority[task.priority]++
    }
    return counts
  }, [tasks])

  // Las métricas siguen al filtro de la barra lateral (no a la búsqueda).
  const stats = useMemo<TaskStats>(() => {
    const result: TaskStats = { pending: 0, today: 0, overdue: 0, completed: 0, total: scopedTasks.length }
    for (const task of scopedTasks) {
      const column = getColumnId(task, today)
      if (column === 'completed') result.completed++
      else result.pending++
      if (column === 'today') result.today++
      if (column === 'overdue') result.overdue++
    }
    return result
  }, [scopedTasks, today])

  const listTabCounts = useMemo(() => {
    const counts: Record<ListFilter, number> = { pending: 0, today: 0, upcoming: 0, overdue: 0, completed: 0 }
    for (const task of visibleTasks) {
      for (const tab of LIST_TABS) {
        if (matchesListFilter(task, tab.filter, today)) counts[tab.filter]++
      }
    }
    return counts
  }, [visibleTasks, today])

  // --- Título según el filtro ---
  let scopeTitle = 'Todas las tareas'
  if (scope.type === 'subject') scopeTitle = subjects.find((s) => s.id === scope.id)?.name ?? 'Materia'
  if (scope.type === 'priority') scopeTitle = `Prioridad ${PRIORITY_LABELS[scope.priority].toLowerCase()}`

  // --- Acciones ---
  function openCreate(dueDate: string | null = null) {
    setCreateDraft({ dueDate })
  }

  // Devuelven el Result para que TaskForm muestre el error DENTRO del modal.
  async function handleCreateTask(values: TaskFormValues): Promise<ApiResult<Task>> {
    const result = await addTask(values)
    if (result.ok) setCreateDraft(null)
    return result
  }

  async function handleUpdateTask(values: TaskFormValues): Promise<ApiResult<Task>> {
    if (!editingTask) return err({ status: 0, message: 'No hay ninguna tarea en edición.' })
    const result = await updateTask(editingTask.id, values)
    if (result.ok) setEditingTask(null)
    return result
  }

  async function handleDeleteTask(id: string) {
    // Confirmar antes de algo irreversible (Nielsen: prevención de errores).
    // Una tarea de Moodle borrada no se vuelve a importar: mejor decirlo antes.
    const fromMoodle = tasks.find((t) => t.id === id)?.source === 'moodle'
    const message = fromMoodle
      ? '¿Seguro que deseas eliminar esta tarea? Viene de Moodle y no se volverá a importar.'
      : '¿Seguro que deseas eliminar esta tarea?'
    if (window.confirm(message)) {
      await deleteTask(id)
      if (editingTask?.id === id) setEditingTask(null)
    }
  }

  // Soltar una tarjeta en otra columna del tablero. La regla de QUÉ cambia la
  // decide `getTaskMove` (probada en board.test.ts); aquí solo se ejecuta.
  async function handleMoveTask(task: Task, column: BoardColumnId) {
    const move = getTaskMove(task, column, today)
    if (!move) return
    if (move.toggle) {
      const toggled = await toggleCompleted(task.id)
      if (!toggled.ok) return // si falla, no seguimos: el error ya se muestra arriba
    }
    if (move.dueDate !== undefined) {
      await updateTask(task.id, { ...task, dueDate: move.dueDate })
    }
  }

  function handleSelectDate(date: string) {
    setSelectedDate(date)
    setCalendarMonth(monthOf(date))
    setDisplayMode('calendar')
  }

  function handleSelectStat(filter: ListFilter) {
    setListFilter(filter)
    setDisplayMode('list')
  }

  async function handleSaveSubject(data: { name: string; color: string }): Promise<ApiResult<Subject>> {
    if (subjectToEdit) return updateSubject(subjectToEdit.id, data)
    return addSubject(data)
  }

  // REGLA: una materia con al menos una tarea (pendiente o completada) no se
  // puede borrar. El backend lo garantiza (409); aquí lo comprobamos antes para
  // abrir el aviso con opciones en vez de mostrar un error.
  async function handleDeleteSubject(id: string) {
    const sub = subjects.find((s) => s.id === id)
    if (!sub) return

    if (tasks.some((t) => t.subjectId === id)) {
      setSubjectToDelete(sub) // → DeleteSubjectModal
      return
    }

    // Sin tareas: se puede borrar, previa confirmación.
    if (window.confirm(`¿Seguro que deseas borrar la materia «${sub.name}»?`)) {
      const result = await deleteSubject(id)
      if (result.ok && scope.type === 'subject' && scope.id === id) setScope({ type: 'all' })
    }
  }

  // El usuario eligió adónde mover las tareas. Tres pasos en orden; si uno
  // falla, paramos y devolvemos su error (el modal lo muestra y sigue abierto):
  //   1. (opcional) crear la materia nueva
  //   2. mover todas las tareas a la materia de destino
  //   3. borrar la materia, que ya quedó libre
  async function handleReassignAndDelete(target: ReassignTarget): Promise<ApiResult<unknown>> {
    if (!subjectToDelete) return err({ status: 0, message: 'No hay ninguna materia seleccionada.' })

    let targetId: string
    if (target.type === 'new') {
      const created = await addSubject({ name: target.name })
      if (!created.ok) return created
      targetId = created.value.id
    } else {
      targetId = target.subjectId
    }

    const moved = await reassignSubject(subjectToDelete.id, targetId)
    if (!moved.ok) return moved

    const deleted = await deleteSubject(subjectToDelete.id)
    if (!deleted.ok) return deleted

    // Si estábamos filtrando por la materia borrada, pasamos a la de destino:
    // así el usuario ve dónde quedaron sus tareas.
    if (scope.type === 'subject' && scope.id === subjectToDelete.id) setScope({ type: 'subject', id: targetId })
    setSubjectToDelete(null)
    return deleted
  }

  const newTaskValues: TaskFormValues = {
    title: '',
    description: '',
    subjectId: scope.type === 'subject' ? scope.id : (subjects[0]?.id ?? ''),
    priority: scope.type === 'priority' ? scope.priority : 'medium',
    dueDate: createDraft?.dueDate ?? null,
  }

  const errorText = error || subjectsError
  const isLoading = loading || subjectsLoading

  return (
    <div className="min-h-screen bg-ink-900 text-slate-100 flex flex-col md:flex-row selection:bg-cyan-500/30 selection:text-cyan-100">
      {/* Fondo: dos halos de luz (azul arriba, índigo abajo) que el vidrio desenfoca */}
      <div aria-hidden="true" className="fixed inset-0 pointer-events-none">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_70%_60%_at_50%_-10%,rgba(14,165,233,0.16),transparent)]" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_50%_50%_at_100%_100%,rgba(129,140,248,0.10),transparent)]" />
      </div>

      <Sidebar
        scope={scope}
        onSelectScope={setScope}
        counts={sidebarCounts}
        subjects={subjects}
        tasks={scopedTasks}
        today={today}
        selectedDate={selectedDate}
        onSelectDate={handleSelectDate}
        onOpenNewTask={() => openCreate()}
        onOpenNewSubject={() => {
          setSubjectToEdit(null)
          setIsSubjectModalOpen(true)
        }}
        onEditSubject={(sub) => {
          setSubjectToEdit(sub)
          setIsSubjectModalOpen(true)
        }}
        onDeleteSubject={handleDeleteSubject}
        isOpenMobile={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
      />

      <main className="flex-1 min-w-0 flex flex-col min-h-screen relative z-10">
        {/* Cabecera: dónde estoy (título) y cómo lo veo (selector de vista) */}
        <header className="sticky top-0 z-20 bg-ink-900/70 backdrop-blur-2xl border-b border-white/[0.06] px-4 md:px-8 py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              className="md:hidden p-2 rounded-full text-slate-400 hover:text-white hover:bg-white/[0.08] transition-colors"
              aria-label="Abrir menú"
            >
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>
            <div className="min-w-0">
              <p className="label-mono text-slate-500 truncate first-letter:uppercase">{formatLongDate(today)}</p>
              <h2 className="text-lg md:text-2xl font-semibold tracking-[-0.03em] text-white truncate">{scopeTitle}</h2>
            </div>
          </div>
          <ViewSwitcher value={displayMode} onChange={setDisplayMode} />
        </header>

        <div className="flex-1 w-full max-w-[1600px] mx-auto px-4 md:px-8 py-6 space-y-6">
          {errorText && (
            <div role="alert" className="rounded-2xl border border-rose-500/30 bg-rose-500/10 backdrop-blur-xl px-4 py-3 text-sm text-rose-200 flex items-center gap-2.5">
              <svg className="w-4 h-4 text-rose-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
              <span>{errorText}</span>
            </div>
          )}

          {displayMode !== 'moodle' && <StatsBar stats={stats} onSelect={handleSelectStat} />}

          {/* Barra de herramientas: ayuda de la vista + búsqueda + orden */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs text-slate-400">{VIEW_HINTS[displayMode]}</p>
            <div className={`items-center gap-2 ${displayMode === 'moodle' ? 'hidden' : 'flex'}`}>
              <div className="relative flex-1 sm:w-64 sm:flex-none">
                <label htmlFor="search" className="sr-only">
                  Buscar tareas
                </label>
                <input
                  id="search"
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar tareas..."
                  className="w-full rounded-full bg-white/[0.04] border border-white/10 pl-9 pr-3 py-2 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-cyan-500/40 focus:border-cyan-400/60 transition-all"
                />
                <svg className="w-3.5 h-3.5 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
              </div>
              <label htmlFor="sort" className="sr-only">
                Ordenar tareas
              </label>
              <select
                id="sort"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortOption)}
                className="rounded-full bg-white/[0.04] border border-white/10 px-3 py-2 text-xs text-slate-300 focus:outline-none focus:ring-2 focus:ring-cyan-500/40"
              >
                <option value="dueDate" className="bg-slate-900">Por fecha límite</option>
                <option value="priority" className="bg-slate-900">Por prioridad</option>
                <option value="createdAt" className="bg-slate-900">Más recientes</option>
                <option value="title" className="bg-slate-900">Por nombre (A-Z)</option>
              </select>
            </div>
          </div>

          {isLoading ? (
            <div className="py-20 text-center text-xs text-slate-500 flex flex-col items-center gap-2" role="status">
              <svg className="animate-spin w-5 h-5 text-cyan-400" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
              </svg>
              <span>Sincronizando con la API...</span>
            </div>
          ) : displayMode === 'board' ? (
            <KanbanBoard
              tasks={visibleTasks}
              subjects={subjects}
              today={today}
              onToggle={toggleCompleted}
              onEdit={setEditingTask}
              onDelete={handleDeleteTask}
              onOpen={(task) => setViewingTaskId(task.id)}
              onMove={handleMoveTask}
              onAdd={(column) => openCreate(getDefaultDueDate(column, today))}
            />
          ) : displayMode === 'calendar' ? (
            <CalendarView
              tasks={visibleTasks}
              subjects={subjects}
              today={today}
              month={calendarMonth}
              onChangeMonth={setCalendarMonth}
              selectedDate={selectedDate}
              onSelectDate={setSelectedDate}
              onToggle={toggleCompleted}
              onEdit={setEditingTask}
              onDelete={handleDeleteTask}
              onOpen={(task) => setViewingTaskId(task.id)}
              onAddOnDate={(date) => openCreate(date)}
            />
          ) : displayMode === 'moodle' ? (
            <MoodleSyncPage
              tasks={tasks}
              subjects={subjects}
              onSynced={() => Promise.all([reloadTasks(), reloadSubjects()])}
              onToggle={toggleCompleted}
              onEdit={setEditingTask}
              onDelete={handleDeleteTask}
              onOpen={(task) => setViewingTaskId(task.id)}
            />
          ) : (
            <section className="max-w-3xl space-y-4">
              {/* Pestañas de estado: equivalen a las columnas del tablero */}
              <div role="group" aria-label="Filtrar por estado" className="flex gap-1.5 overflow-x-auto pb-1">
                {LIST_TABS.map((tab) => {
                  const active = listFilter === tab.filter
                  return (
                    <button
                      key={tab.filter}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setListFilter(tab.filter)}
                      className={`shrink-0 flex items-center gap-2 px-3.5 py-1.5 rounded-full border text-xs font-medium transition-all ${
                        active
                          ? 'border-cyan-400/50 bg-cyan-500/15 text-cyan-100'
                          : 'border-white/10 text-slate-400 hover:text-white hover:border-white/20'
                      }`}
                    >
                      {tab.label}
                      <span className="font-mono text-[11px] opacity-70">{listTabCounts[tab.filter]}</span>
                    </button>
                  )
                })}
              </div>
              <TaskList
                tasks={listTasks}
                subjects={subjects}
                onToggle={toggleCompleted}
                onEdit={setEditingTask}
                onDelete={handleDeleteTask}
                onOpen={(task) => setViewingTaskId(task.id)}
                emptyMessage={LIST_TABS.find((t) => t.filter === listFilter)?.empty ?? ''}
                onQuickAdd={listFilter === 'completed' ? undefined : () => openCreate(listFilter === 'today' ? today : null)}
              />
            </section>
          )}
        </div>
      </main>

      {createDraft && (
        <Modal eyebrow="Nueva tarea" title="¿Qué tienes que hacer?" onClose={() => setCreateDraft(null)}>
          <TaskForm initialValues={newTaskValues} submitLabel="Añadir tarea" subjects={subjects} onSubmit={handleCreateTask} onCancel={() => setCreateDraft(null)} />
        </Modal>
      )}

      {viewingTask && (
        <TaskDetailModal
          task={viewingTask}
          subjects={subjects}
          onClose={() => setViewingTaskId(null)}
          // De "ver" a "editar": cerramos esta ventana y abrimos la de edición.
          onEdit={(task) => {
            setViewingTaskId(null)
            setEditingTask(task)
          }}
        />
      )}

      {editingTask && (
        <Modal eyebrow="Editar tarea" title={editingTask.title} onClose={() => setEditingTask(null)}>
          <TaskForm
            key={editingTask.id}
            initialValues={editingTask}
            submitLabel="Guardar cambios"
            subjects={subjects}
            onSubmit={handleUpdateTask}
            onCancel={() => setEditingTask(null)}
          />
        </Modal>
      )}

      {isSubjectModalOpen && (
        <SubjectModal
          subjectToEdit={subjectToEdit}
          onClose={() => {
            setIsSubjectModalOpen(false)
            setSubjectToEdit(null)
          }}
          onSave={handleSaveSubject}
        />
      )}

      {subjectToDelete && (
        <DeleteSubjectModal
          subject={subjectToDelete}
          taskCount={tasks.filter((t) => t.subjectId === subjectToDelete.id).length}
          otherSubjects={subjects.filter((s) => s.id !== subjectToDelete.id)}
          onCancel={() => setSubjectToDelete(null)}
          onConfirm={handleReassignAndDelete}
        />
      )}
    </div>
  )
}
