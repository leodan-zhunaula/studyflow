import { useEffect, useMemo, useState } from 'react'
import type { ApiResult } from './api/client'
import { CalendarView } from './components/CalendarView'
import { KanbanBoard } from './components/KanbanBoard'
import { Modal } from './components/Modal'
import { MoodleSyncPage } from './components/MoodleSyncPage'
import { Sidebar } from './components/Sidebar'
import { OfflineBanner } from './components/OfflineBanner'
import { useServerStatus } from './hooks/useServerStatus'
import type { SidebarCounts } from './components/Sidebar'
import { StatsBar } from './components/StatsBar'
import type { TaskStats } from './components/StatsBar'
import { SubjectModal } from './components/SubjectModal'
import { DeleteSubjectModal, type DeleteChoice } from './components/DeleteSubjectModal'
import { TaskDetailModal } from './components/TaskDetailModal'
import { TaskForm } from './components/TaskForm'
import { TaskList } from './components/TaskList'
import { ViewSwitcher } from './components/ViewSwitcher'
import { errorBoxClass, iconButtonClass, primaryButtonClass, secondaryButtonClass, surfaceCompactFieldClass, surfaceFieldClass } from './components/ui'
import { useSubjects } from './hooks/useSubjects'
import { useTasks } from './hooks/useTasks'
import { useTheme } from './theme/useTheme'
import { SettingsPage } from './components/settings/SettingsPage'
import { useMoodleConnection } from './hooks/useMoodleConnection'
import { useSettings } from './hooks/useSettings'
import { SettingsContext } from './settings/SettingsContext'
import type { Priority, Subject, Task, TaskFormValues } from './types'
import type { DisplayMode, ListFilter, MonthCursor, Scope, SortOption } from './viewTypes'
import { PRIORITY_LABELS } from './viewTypes'
import { getColumnId, getDefaultDueDate, getTaskMove } from './utils/board'
import type { BoardColumnId } from './utils/board'
import { getNow, parseDateKey } from './utils/date'
import { err } from './utils/result'
import { compareByDue } from './utils/taskOrder'
import { describeCreatedTask } from './utils/taskNotice'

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
  settings: '',
}

const PRIORITY_WEIGHTS: Record<Priority, number> = { high: 3, medium: 2, low: 1 }

function matchesListFilter(task: Task, filter: ListFilter, today: string, nowTime: string): boolean {
  if (filter === 'pending') return !task.completed
  // Las demás pestañas equivalen exactamente a una columna del tablero.
  return getColumnId(task, today, nowTime) === filter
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

  const theme = useTheme()
  // Ajustes de la cuenta y estado de la conexión con Moodle (datos simulados con la
  // forma del contrato hasta que el backend los implemente; ver api/mode.ts).
  const settingsState = useSettings()
  const moodleConnection = useMoodleConnection()
  // ¿Responde el servidor? Al volver la conexión, recargamos todo: lo que se
  // ve en pantalla podría estar desactualizado (pantalla 51 «Sin conexión»).
  const server = useServerStatus({
    onReconnect: () => Promise.all([reloadTasks(), reloadSubjects(), moodleConnection.refresh()]),
  })
  const offline = server.online === false

  // Se recalcula en cada render: si la app sigue abierta pasada la medianoche,
  // la siguiente interacción ya usa el día nuevo. `nowTime` ('HH:MM') hace falta
  // porque una tarea de hoy con hora ya pasada está vencida.
  const { today, nowTime } = getNow()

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
  // Aviso tras crear una tarea sin materia o sin fecha (pantalla 34): dónde la
  // encontrará y un atajo para completar sus detalles.
  const [createdNotice, setCreatedNotice] = useState<{ task: Task; message: string } | null>(null)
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
        if (scope.type === 'noSubject') return task.subjectId === null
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
        // Fecha y, dentro del mismo día, hora (sin hora = fin del día).
        if (sortBy === 'dueDate') return compareByDue(a, b)
        if (sortBy === 'priority') return PRIORITY_WEIGHTS[b.priority] - PRIORITY_WEIGHTS[a.priority]
        if (sortBy === 'title') return a.title.localeCompare(b.title)
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      })
  }, [scopedTasks, searchQuery, sortBy])

  const listTasks = useMemo(
    () => visibleTasks.filter((task) => matchesListFilter(task, listFilter, today, nowTime)),
    [visibleTasks, listFilter, today, nowTime],
  )

  // --- Contadores ---
  const sidebarCounts = useMemo<SidebarCounts>(() => {
    const counts: SidebarCounts = { all: 0, noSubject: 0, bySubject: {}, byPriority: { high: 0, medium: 0, low: 0 } }
    for (const task of tasks) {
      if (task.completed) continue
      counts.all++
      if (task.subjectId === null) counts.noSubject++
      else counts.bySubject[task.subjectId] = (counts.bySubject[task.subjectId] ?? 0) + 1
      counts.byPriority[task.priority]++
    }
    return counts
  }, [tasks])

  // Las métricas siguen al filtro de la barra lateral (no a la búsqueda).
  const stats = useMemo<TaskStats>(() => {
    const result: TaskStats = { pending: 0, today: 0, overdue: 0, completed: 0, total: scopedTasks.length }
    for (const task of scopedTasks) {
      const column = getColumnId(task, today, nowTime)
      if (column === 'completed') result.completed++
      else result.pending++
      if (column === 'today') result.today++
      if (column === 'overdue') result.overdue++
    }
    return result
  }, [scopedTasks, today, nowTime])

  const listTabCounts = useMemo(() => {
    const counts: Record<ListFilter, number> = { pending: 0, today: 0, upcoming: 0, overdue: 0, completed: 0 }
    for (const task of visibleTasks) {
      for (const tab of LIST_TABS) {
        if (matchesListFilter(task, tab.filter, today, nowTime)) counts[tab.filter]++
      }
    }
    return counts
  }, [visibleTasks, today, nowTime])

  // --- Título según el filtro ---
  let scopeTitle = 'Todas las tareas'
  if (scope.type === 'subject') scopeTitle = subjects.find((s) => s.id === scope.id)?.name ?? 'Materia'
  if (scope.type === 'noSubject') scopeTitle = 'Sin materia'
  if (scope.type === 'priority') scopeTitle = `Prioridad ${PRIORITY_LABELS[scope.priority].toLowerCase()}`

  // --- Acciones ---
  function openCreate(dueDate: string | null = null) {
    // Sin conexión no abrimos el formulario: lo escrito se perdería al guardar.
    if (offline) return
    setCreateDraft({ dueDate })
  }

  // Devuelven el Result para que TaskForm muestre el error DENTRO del modal.
  async function handleCreateTask(values: TaskFormValues): Promise<ApiResult<Task>> {
    const result = await addTask(values)
    if (result.ok) {
      setCreateDraft(null)
      const message = describeCreatedTask(result.value)
      setCreatedNotice(message ? { task: result.value, message } : null)
    }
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
    // Arrastrar no es un botón: <fieldset disabled> no lo bloquea. Lo cortamos aquí.
    if (offline) return
    const move = getTaskMove(task, column, today, nowTime)
    if (!move) return
    if (move.toggle) {
      const toggled = await toggleCompleted(task.id)
      if (!toggled.ok) return // si falla, no seguimos: el error ya se muestra arriba
    }
    if (move.dueDate !== undefined || move.dueTime !== undefined) {
      // `undefined` = no tocar ese campo; `null` = quitarlo.
      await updateTask(task.id, {
        ...task,
        dueDate: move.dueDate !== undefined ? move.dueDate : task.dueDate,
        dueTime: move.dueTime !== undefined ? move.dueTime : task.dueTime,
      })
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

  // La persona eligió qué hacer con las tareas (pantalla 27). UNA sola llamada:
  // el backend mueve las tareas y borra la materia en el mismo paso, así no
  // puede quedar a medias. Si falla, devolvemos el error (el modal lo muestra y
  // sigue abierto).
  async function handleDeleteWithChoice(choice: DeleteChoice): Promise<ApiResult<unknown>> {
    if (!subjectToDelete) return err({ status: 0, message: 'No hay ninguna materia seleccionada.' })

    const deleted = await deleteSubject(
      subjectToDelete.id,
      choice.type === 'merge' ? { tasks: 'merge', intoSubjectId: choice.intoSubjectId } : { tasks: 'unassign' },
    )
    if (!deleted.ok) return deleted

    // Muchas tareas cambiaron de materia en el servidor: volvemos a pedirlas.
    await reloadTasks()

    // Si estábamos filtrando por la materia borrada, pasamos al filtro donde
    // quedaron sus tareas: así la persona ve adónde fueron.
    if (scope.type === 'subject' && scope.id === subjectToDelete.id) {
      setScope(choice.type === 'merge' ? { type: 'subject', id: choice.intoSubjectId } : { type: 'noSubject' })
    }
    setSubjectToDelete(null)
    return deleted
  }

  // «Reasignar una por una»: no se borra nada todavía. Mostramos solo las tareas
  // de esa materia para editarlas a mano; cuando quede vacía, se borra sin más.
  function handleReviewOneByOne() {
    if (!subjectToDelete) return
    setScope({ type: 'subject', id: subjectToDelete.id })
    setDisplayMode('list')
    setListFilter('pending')
    setSubjectToDelete(null)
  }

  const newTaskValues: TaskFormValues = {
    title: '',
    description: '',
    // Una tarea nueva nace «Sin materia» (null) salvo que se cree desde una materia.
    subjectId: scope.type === 'subject' ? scope.id : null,
    // Prioridad del filtro activo o la «por defecto» de Configuración › General.
    priority: scope.type === 'priority' ? scope.priority : settingsState.settings.defaultPriority,
    dueDate: createDraft?.dueDate ?? null,
    dueTime: null,
  }

  const isSettings = displayMode === 'settings'
  // Elegir un filtro del menú lateral desde Configuración devuelve a las tareas.
  function handleSelectScope(next: Scope) {
    setScope(next)
    if (displayMode === 'settings') setDisplayMode('list')
  }

  const errorText = error || subjectsError
  const isLoading = loading || subjectsLoading

  return (
    <SettingsContext.Provider value={settingsState}>
    <div className="min-h-screen bg-bg-app text-text-primary flex flex-col md:flex-row">

      <Sidebar
        scope={scope}
        onSelectScope={handleSelectScope}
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
        settingsOpen={isSettings}
        onOpenSettings={() => {
          setDisplayMode('settings')
          setMobileSidebarOpen(false)
        }}
        resolvedTheme={theme.resolved}
        serverOnline={server.online}
        onToggleTheme={() => theme.choosePreference(theme.resolved === 'dark' ? 'light' : 'dark')}
      />

      <main className="flex-1 min-w-0 flex flex-col min-h-screen">
        {/* Cabecera: dónde estoy (título) y cómo lo veo (selector de vista) */}
        <header className="sticky top-0 z-20 bg-bg-app border-b border-border-subtle px-4 md:px-8 py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              className={`md:hidden ${iconButtonClass}`}
              aria-label="Abrir menú"
            >
              <svg className="size-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>
            <div className="min-w-0">
              <h2 className="text-modal-title md:text-page-title text-text-primary truncate">{isSettings ? 'Configuración' : scopeTitle}</h2>
              <p className="text-body-small text-text-muted truncate">
                {isSettings ? 'Se guarda automáticamente' : `${stats.pending} ${stats.pending === 1 ? 'pendiente' : 'pendientes'} · ordenadas por fecha límite`}
              </p>
            </div>
          </div>
          {!isSettings && (
          <div className="flex items-center gap-2.5">
            <ViewSwitcher value={displayMode} onChange={setDisplayMode} />
            <button type="button" onClick={() => openCreate()} disabled={offline} className={`hidden sm:inline-flex ${primaryButtonClass}`}>
              <svg className="size-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
              </svg>
              Nueva tarea
            </button>
          </div>
          )}
        </header>

        <div className="flex-1 w-full max-w-screen-2xl mx-auto px-4 md:px-8 py-6 space-y-6">
          {offline && (
            <OfflineBanner lastOnlineAt={server.lastOnlineAt} checking={server.checking} onRetry={() => void server.retry()} />
          )}

          {/* Sin conexión, el aviso de arriba ya lo explica: el error técnico
              («Error del servidor (502)…») solo añadiría ruido. */}
          {errorText && !offline && (
            <div role="alert" className={`flex items-center gap-2.5 ${errorBoxClass}`}>
              <svg className="size-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
              <span>{errorText}</span>
            </div>
          )}

          {createdNotice && (
            <div role="status" className="flex flex-wrap items-center gap-3 rounded-md bg-status-success-soft px-4 py-3 text-body-small text-text-primary">
              <svg className="size-4 shrink-0 text-status-success-text" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <span className="min-w-0 flex-1">{createdNotice.message}</span>
              <button
                type="button"
                onClick={() => {
                  setEditingTask(createdNotice.task)
                  setCreatedNotice(null)
                }}
                className={secondaryButtonClass}
              >
                Añadir detalles
              </button>
              <button type="button" onClick={() => setCreatedNotice(null)} className={iconButtonClass} aria-label="Cerrar aviso">
                <svg className="size-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
          )}

          {displayMode !== 'moodle' && !isSettings && <StatsBar stats={stats} onSelect={handleSelectStat} />}

          {/* Barra de herramientas: ayuda de la vista + búsqueda + orden */}
          <div className={`flex-col sm:flex-row sm:items-center justify-between gap-3 ${isSettings ? 'hidden' : 'flex'}`}>
            <p className="text-body-small text-text-secondary">{VIEW_HINTS[displayMode]}</p>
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
                  className={`${surfaceFieldClass} rounded-full pl-9`}
                />
                <svg className="size-3.5 text-text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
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
                className={surfaceCompactFieldClass}
              >
                <option value="dueDate">Por fecha límite</option>
                <option value="priority">Por prioridad</option>
                <option value="createdAt">Más recientes</option>
                <option value="title">Por nombre (A-Z)</option>
              </select>
            </div>
          </div>

          {/* <fieldset disabled> desactiva de golpe TODOS los botones, casillas y
              campos de dentro (es HTML nativo: también para el teclado y los
              lectores de pantalla). Sin conexión las tareas se pueden ver pero
              no tocar. `contents` hace que no altere el diseño. */}
          <fieldset disabled={offline} className="contents">
          {isSettings ? (
            <SettingsPage
              settings={settingsState.settings}
              settingsLoading={settingsState.loading}
              settingsError={settingsState.error}
              update={settingsState.update}
              connection={moodleConnection.connection}
              connectionError={moodleConnection.error}
              onSaveUrl={moodleConnection.save}
              onTest={moodleConnection.test}
              onDisconnect={moodleConnection.disconnect}
              theme={theme}
            />
          ) : isLoading ? (
            <div className="py-20 text-center text-body-small text-text-muted flex flex-col items-center gap-2" role="status">
              <svg className="animate-spin size-5 text-accent-default" fill="none" viewBox="0 0 24 24">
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
              nowTime={nowTime}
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
              onSyncAttempted={moodleConnection.refresh}
              onToggle={toggleCompleted}
              onEdit={setEditingTask}
              onDelete={handleDeleteTask}
              onOpen={(task) => setViewingTaskId(task.id)}
            />
          ) : (
            <section className="max-w-3xl space-y-4">
              {/* Pestañas de estado: equivalen a las columnas del tablero */}
              <div role="group" aria-label="Filtrar por estado" className="flex gap-1 overflow-x-auto border-b border-border-subtle pb-2">
                {LIST_TABS.map((tab) => {
                  const active = listFilter === tab.filter
                  return (
                    <button
                      key={tab.filter}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setListFilter(tab.filter)}
                      className={`shrink-0 flex items-center gap-1.5 min-h-11 md:min-h-0 px-2.5 md:py-1.5 rounded-full text-label-small transition-colors ${
                        active ? 'bg-accent-soft text-accent-text' : 'text-text-secondary hover:bg-bg-surface-hover'
                      }`}
                    >
                      {tab.label} · {listTabCounts[tab.filter]}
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
                // «Pendientes» se reparte en secciones por vencimiento (pantalla 34).
                groupBy={listFilter === 'pending' ? { today, nowTime } : undefined}
              />
            </section>
          )}
          </fieldset>
        </div>
      </main>

      {createDraft && (
        <Modal title="Nueva tarea" onClose={() => setCreateDraft(null)}>
          <TaskForm initialValues={newTaskValues} submitLabel="Crear tarea" subjects={subjects} onSubmit={handleCreateTask} onCancel={() => setCreateDraft(null)} />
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
        <Modal title="Editar tarea" onClose={() => setEditingTask(null)}>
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
          importedCount={tasks.filter((t) => t.subjectId === subjectToDelete.id && t.source === 'moodle').length}
          otherSubjects={subjects.filter((s) => s.id !== subjectToDelete.id)}
          onCancel={() => setSubjectToDelete(null)}
          onConfirm={handleDeleteWithChoice}
          onReviewOneByOne={handleReviewOneByOne}
        />
      )}
    </div>
    </SettingsContext.Provider>
  )
}
