import { useEffect, useMemo, useRef, useState } from 'react'
import type { ApiResult } from './api/client'
import { CalendarView } from './components/CalendarView'
import { KanbanBoard } from './components/KanbanBoard'
import { Modal } from './components/Modal'
import { MoodlePage, type MoodleView } from './components/moodle/MoodlePage'
import { Icon, type IconName } from './components/Icon'
import { Sidebar } from './components/Sidebar'
import type { AppSection } from './components/Sidebar'
import { AssistantPage } from './components/assistant/AssistantPage'
import { DocumentsPage } from './components/documents/DocumentsPage'
import { HomePage } from './components/home/HomePage'
import { NotificationCenter } from './components/NotificationCenter'
import { BoardSkeleton, CalendarSkeleton, DashboardSkeleton, ErrorState, TaskListSkeleton } from './components/Skeleton'
import { DEMO_DOCUMENTS } from './demo/documents'
import { useNotifications } from './hooks/useNotifications'
import { computeHomeStats, countDueThisWeek, describeHomeSubtitle } from './utils/home'
import { OfflineBanner } from './components/OfflineBanner'
import { ThemeBackdrop } from './components/ThemeBackdrop'
import { FirstUseState, NoResultsState } from './components/TasksEmptyStates'
import { useScrolled } from './hooks/useScrolled'
import { useServerStatus } from './hooks/useServerStatus'
import type { SidebarCounts } from './components/Sidebar'
import { SubjectModal } from './components/SubjectModal'
import { DeleteSubjectModal, type DeleteChoice } from './components/DeleteSubjectModal'
import { TaskEditorModal } from './components/editor/TaskEditorModal'
import { SUBJECT_PRESET_COLORS } from './utils/subjectPresets'
import { TaskForm } from './components/TaskForm'
import { TaskList } from './components/TaskList'
import { ViewSwitcher } from './components/ViewSwitcher'
import { errorBoxClass, iconButtonClass, primaryButtonClass, secondaryButtonClass, surfaceCompactFieldClass, surfaceFieldClass } from './components/ui'
import { putMoodleCourse } from './api/moodle'
import { forgetReminder } from './api/taskReminders'
import { useSubjects } from './hooks/useSubjects'
import { useStats } from './hooks/useStats'
import { useTasks } from './hooks/useTasks'
import { useTheme } from './theme/useTheme'
import { SettingsPage } from './components/settings/SettingsPage'
import { useMoodleConnection } from './hooks/useMoodleConnection'
import { useMoodleSync } from './hooks/useMoodleSync'
import { describeMoodleSubtitle, type ReviewTab } from './utils/reviewView'
import type { SettingsSection } from './components/settings/SettingsPage'
import { useSettings } from './hooks/useSettings'
import { useTimezoneSync } from './hooks/useTimezoneSync'
import { SettingsContext } from './settings/SettingsContext'
import type { Priority, Subject, Task, TaskFormValues } from './types'
import type { DisplayMode, ListFilter, MonthCursor, Scope, SortOption } from './viewTypes'
import { getColumnId, getDefaultDueDate, getTaskMove } from './utils/board'
import type { BoardColumnId } from './utils/board'
import { getNow, nowDate, parseDateKey } from './utils/date'
import { err } from './utils/result'
import { compareByDue } from './utils/taskOrder'
import { describeCreatedTask } from './utils/taskNotice'
import type { ReminderPayload } from './utils/reminder'

// =============================================================================
// App — el "director de orquesta"
// =============================================================================
// App guarda el estado compartido (qué filtro, qué vista, qué modal está
// abierto) y se lo pasa a los componentes por props. Los componentes no se
// hablan entre sí: avisan a App con funciones (onSelectScope, onMove...) y App
// decide. Así el flujo de datos va siempre en una dirección: de arriba abajo.
// -----------------------------------------------------------------------------

const LIST_TABS: Array<{ filter: ListFilter; label: string; empty: string; icon: IconName }> = [
  { filter: 'pending', icon: 'list', label: 'Pendientes', empty: 'No tienes tareas pendientes. Buen momento para planificar la semana.' },
  { filter: 'today', icon: 'calendar', label: 'Hoy', empty: 'Nada vence hoy.' },
  { filter: 'upcoming', icon: 'clock', label: 'Próximas', empty: 'No hay tareas programadas para los próximos días.' },
  { filter: 'overdue', icon: 'warning', label: 'Vencidas', empty: 'Ninguna tarea vencida. Vas al día.' },
  { filter: 'completed', icon: 'checkCircle', label: 'Completadas', empty: 'Aún no has completado tareas en este filtro.' },
]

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
  // Estadística histórica de Inicio (GET /api/stats): se vuelve a pedir al completar, desmarcar, crear o borrar.
  const historic = useStats(tasks)

  const theme = useTheme()
  // Cabecera fija: transparente arriba del todo, con fondo al desplazar (regla 3 de layout).
  const { sentinel, scrolled } = useScrolled()
  // Ajustes de la cuenta y estado de la conexión con Moodle (datos simulados con la
  // forma del contrato hasta que el backend los implemente; ver api/mode.ts).
  const settingsState = useSettings()
  // Q-11: la zona la fija el navegador; se guarda en Settings.timezone para que el servidor lea lo mismo.
  useTimezoneSync(settingsState)
  const moodleConnection = useMoodleConnection()
  // ¿Responde el servidor? Al volver la conexión, recargamos todo: lo que se
  // ve en pantalla podría estar desactualizado (pantalla 51 «Sin conexión»).
  const server = useServerStatus({
    onReconnect: () => Promise.all([reloadTasks(), reloadSubjects(), moodleConnection.refresh()]),
  })
  const offline = server.online === false

  // «Sincronizar ahora»: tras sincronizar se vuelve a leer todo lo que pudo cambiar.
  const moodleSync = useMoodleSync(async () => {
    await Promise.all([reloadTasks(), reloadSubjects(), moodleConnection.refresh()])
  })

  // Se recalcula en cada render: si la app sigue abierta pasada la medianoche,
  // la siguiente interacción ya usa el día nuevo. `nowTime` ('HH:MM') hace falta
  // porque una tarea de hoy con hora ya pasada está vencida.
  const { today, nowTime } = getNow()

  // --- Estado de la interfaz ---
  // Sección de la app (menú lateral) y, dentro de Tareas, cómo se ven (tablero, lista, calendario).
  const [section, setSection] = useState<AppSection>('tasks')
  const [displayMode, setDisplayMode] = useState<DisplayMode>('board')
  const [settingsSection, setSettingsSection] = useState<SettingsSection>('general')
  const [moodleView, setMoodleView] = useState<MoodleView>('summary')
  const [reviewTab, setReviewTab] = useState<ReviewTab>('missing')
  const [scope, setScope] = useState<Scope>({ type: 'all' })
  // Filtro por prioridad: independiente de la materia (barra de herramientas de Figma).
  const [priorityFilter, setPriorityFilter] = useState<Priority | 'all'>('all')
  const [listFilter, setListFilter] = useState<ListFilter>('pending')
  const [searchQuery, setSearchQuery] = useState('')
  const [sortBy, setSortBy] = useState<SortOption>('dueDate')
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false)
  // Datos de ejemplo de las pantallas sin API: avisos (41), subida de PDF (05) y chat (06).
  // Avisos (contrato § 2.8): vía api/notifications.ts, que hoy responde con un ejemplo hasta que
  // el backend sirva GET /notifications. El aviso de «por revisar» usa el contador real de Moodle.
  const notificationsState = useNotifications(moodleConnection.connection?.reviewCount ?? 0)
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const [uploadHint, setUploadHint] = useState(false)
  const [assistantKey, setAssistantKey] = useState(0)
  const [retrying, setRetrying] = useState(false)
  // Aviso si no se pudo guardar la regla del curso de Moodle al borrar una materia (pantalla 27).
  const [ruleError, setRuleError] = useState('')
  const searchRef = useRef<HTMLInputElement>(null)
  const [selectedDate, setSelectedDate] = useState(today)
  const [calendarMonth, setCalendarMonth] = useState<MonthCursor>(() => monthOf(today))

  // --- Modales ---
  // null = cerrado. Si tiene valor, el modal de "nueva tarea" está abierto y
  // `dueDate` es la fecha con la que nace (según desde dónde se abrió).
  const [createDraft, setCreateDraft] = useState<{ dueDate: string | null } | null>(null)
  // Aviso tras crear una tarea sin materia o sin fecha (pantalla 34): dónde la
  // encontrará y un atajo para completar sus detalles.
  const [createdNotice, setCreatedNotice] = useState<{ task: Task; message: string } | null>(null)
  // Tarea cuyo detalle se está viendo. Guardamos solo su id y buscamos la tarea
  // en `tasks` en cada render: así la ventana siempre muestra la versión actual
  // (y se cierra sola si la tarea desaparece).
  const [viewingTaskId, setViewingTaskId] = useState<string | null>(null)
  const viewingTask = tasks.find((t) => t.id === viewingTaskId) ?? null
  // Ver y editar son lo mismo: una sola ventana con campos editables (pantallas 10 y 26).
  const editingTask = viewingTask
  const setEditingTask = (task: Task | null) => setViewingTaskId(task?.id ?? null)
  const [isSubjectModalOpen, setIsSubjectModalOpen] = useState(false)
  const [subjectToEdit, setSubjectToEdit] = useState<Subject | null>(null)
  // Materia con tareas que el usuario intentó borrar (abre el aviso de reasignar).
  const [subjectToDelete, setSubjectToDelete] = useState<Subject | null>(null)

  const anyModalOpen =
    createDraft !== null || viewingTask !== null || isSubjectModalOpen || subjectToDelete !== null

  // --- Atajo de teclado: "N" = nueva tarea ---
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (anyModalOpen || event.ctrlKey || event.metaKey || event.altKey) return
      if (isTypingTarget(event.target)) return
      // «/» lleva al buscador (Figma lo muestra en el campo); «N» abre Nueva tarea.
      if (event.key === '/' && searchRef.current) {
        event.preventDefault()
        searchRef.current.focus()
        return
      }
      if (event.key.toLowerCase() !== 'n') return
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
        if (priorityFilter !== 'all' && task.priority !== priorityFilter) return false
        if (scope.type === 'subject') return task.subjectId === scope.id
        if (scope.type === 'noSubject') return task.subjectId === null
        return true
      }),
    [tasks, scope, priorityFilter],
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
    const counts: SidebarCounts = { all: 0, noSubject: 0, bySubject: {} }
    for (const task of tasks) {
      if (task.completed) continue
      counts.all++
      if (task.subjectId === null) counts.noSubject++
      else counts.bySubject[task.subjectId] = (counts.bySubject[task.subjectId] ?? 0) + 1
    }
    return counts
  }, [tasks])

  // Pendientes de lo que se está viendo (subtítulo de la cabecera de Tareas).
  const pendingCount = useMemo(() => scopedTasks.filter((t) => !t.completed).length, [scopedTasks])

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
  let scopeTitle = 'Tareas'
  if (scope.type === 'subject') scopeTitle = subjects.find((s) => s.id === scope.id)?.name ?? 'Materia'
  if (scope.type === 'noSubject') scopeTitle = 'Sin materia'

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

  // Guardar desde el editor: todo va en `PUT /tasks/:id` (incluida «completada»). La ventana se
  // cierra solo si salió bien.
  async function handleSaveTask(values: TaskFormValues & Partial<ReminderPayload>, completed: boolean): Promise<ApiResult<unknown>> {
    if (!editingTask) return err({ status: 0, message: 'No hay ninguna tarea en edición.' })
    // Una sola petición: el backend acepta `completed` en el mismo PUT (confirmado en el código).
    const result = await updateTask(editingTask.id, { ...values, completed })
    if (!result.ok) return result
    setEditingTask(null)
    return result
  }

  // «Crear materia «…»» del selector: nace con el primer color de la paleta que no esté en uso.
  async function handleCreateSubjectInline(name: string): Promise<Subject | null> {
    const used = new Set(subjects.map((s) => s.color))
    const color = (SUBJECT_PRESET_COLORS.find((c) => !used.has(c.id)) ?? SUBJECT_PRESET_COLORS[0]).id
    const result = await addSubject({ name, color })
    return result.ok ? result.value : null
  }

  async function handleDeleteTask(id: string) {
    // Confirmar antes de algo irreversible (Nielsen: prevención de errores).
    // Una tarea de Moodle borrada no se vuelve a importar: mejor decirlo antes.
    const fromMoodle = tasks.find((t) => t.id === id)?.source === 'moodle'
    const message = fromMoodle
      ? '¿Seguro que deseas eliminar esta tarea? Viene de Moodle y no se volverá a importar.'
      : '¿Seguro que deseas eliminar esta tarea?'
    if (window.confirm(message)) {
      const deleted = await deleteTask(id)
      // Su recordatorio local ya no tiene a qué tarea pertenecer (api/taskReminders.ts).
      if (deleted.ok) forgetReminder(id)
      if (viewingTaskId === id) setEditingTask(null)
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
      // Solo los campos del formulario: `completed` NO se envía (acabamos de cambiarlo con toggle
      // y mandar el valor viejo de `task` lo desharía).
      await updateTask(task.id, {
        title: task.title,
        description: task.description,
        subjectId: task.subjectId,
        priority: task.priority,
        dueDate: move.dueDate !== undefined ? move.dueDate : task.dueDate,
        dueTime: move.dueTime !== undefined ? move.dueTime : task.dueTime,
      })
    }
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

    const code = subjectToDelete.moodleCourseCode
    const deleted = await deleteSubject(
      subjectToDelete.id,
      choice.type === 'merge' ? { tasks: 'merge', intoSubjectId: choice.intoSubjectId } : { tasks: 'unassign' },
    )
    if (!deleted.ok) return deleted

    // Materia de Moodle (segunda pregunta de la pantalla 27): se guarda la regla del curso. Sin
    // esta llamada la siguiente sincronización la recrearía. Si falla, la materia YA se borró:
    // se avisa arriba (no se reabre el diálogo) para que la persona lo sepa.
    if (code && choice.policy) {
      const rule = await putMoodleCourse(code, { subjectId: choice.type === 'merge' ? choice.intoSubjectId : null, policy: choice.policy })
      if (!rule.ok) setRuleError(`La materia se borró, pero no se pudo guardar qué hacer con ella en Moodle (${rule.error.message}). La próxima sincronización podría volver a crearla.`)
    }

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
    setSection('tasks')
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
    priority: priorityFilter !== 'all' ? priorityFilter : settingsState.settings.defaultPriority,
    dueDate: createDraft?.dueDate ?? null,
    dueTime: null,
  }

  const isHome = section === 'home'
  const isDocuments = section === 'documents'
  const isAssistant = section === 'assistant'
  const isSettings = section === 'settings'
  const isMoodle = section === 'moodle'
  const isTasks = section === 'tasks'
  const unreadNotifications = notificationsState.unreadCount
  // Elegir una materia del menú lateral lleva a Tareas, venga de donde venga.
  function handleSelectScope(next: Scope) {
    setScope(next)
    setSection('tasks')
  }

  // Abre Configuración directamente en una sección (p. ej. Moodle → «Configurar»).
  function openSettings(next: SettingsSection) {
    setSettingsSection(next)
    setSection('settings')
    setMobileSidebarOpen(false)
  }

  const errorText = error || subjectsError
  const isLoading = loading || subjectsLoading
  // «Sin resultados» (pantalla 49): hay tareas, pero la búsqueda o los filtros no coinciden con ninguna.
  // «Primer uso» (48): la cuenta no tiene ninguna tarea.
  const filtersActive = searchQuery.trim() !== '' || priorityFilter !== 'all' || scope.type !== 'all'
  const noResults = tasks.length > 0 && visibleTasks.length === 0 && filtersActive
  const firstUse = !isLoading && !errorText && tasks.length === 0
  function clearFilters() {
    setSearchQuery('')
    setPriorityFilter('all')
    setScope({ type: 'all' })
  }
  // Sin datos y con error (p. ej. servidor caído al abrir): estado de error con «Reintentar».
  // Incluye el caso «sin conexión»: un tablero VACÍO («Nada vencido. Vas al día.») sería engañoso si lo que
  // pasó es que no se pudo cargar nada.
  const loadFailed = Boolean(error || subjectsError) && !isLoading && tasks.length === 0
  async function retryLoad() {
    setRetrying(true)
    await Promise.all([reloadTasks(), reloadSubjects()])
    setRetrying(false)
  }

  return (
    <SettingsContext.Provider value={settingsState}>
    <div className="min-h-screen bg-bg-app text-text-primary flex flex-col md:flex-row">
      <ThemeBackdrop special={theme.special} />

      <Sidebar
        section={section}
        onSelectSection={(next) => {
          setSection(next)
          if (next === 'moodle') setMoodleView('summary')
          if (next === 'documents') setUploadHint(false)
        }}
        moodleReviewCount={moodleConnection.connection?.reviewCount ?? 0}
        documentsCount={DEMO_DOCUMENTS.length}
        unreadNotifications={unreadNotifications}
        notificationsOpen={notificationsOpen}
        onToggleNotifications={() => setNotificationsOpen((o) => !o)}
        scope={scope}
        onSelectScope={handleSelectScope}
        counts={sidebarCounts}
        subjects={subjects}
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
        onOpenSettings={() => openSettings('general')}
        resolvedTheme={theme.resolved}
        serverOnline={server.online}
        onToggleTheme={() => theme.choosePreference(theme.resolved === 'dark' ? 'light' : 'dark')}
      />

      {/* UN solo contenedor con scroll por página (regla 1 de layout): así la barra de
          desplazamiento aparece siempre en el mismo sitio y, con `scrollbar-gutter: stable`,
          el contenido no se mueve al cambiar de pestaña o de vista. */}
      <main className="flex-1 min-w-0 flex flex-col h-screen sf-scroll-main">
        {/* Centinela de 1 px: al salir de la pantalla, la cabecera gana fondo (useScrolled). */}
        <div ref={sentinel} className="h-px shrink-0" aria-hidden="true" />
        {/* Cabecera: dónde estoy (título) y cómo lo veo (selector de vista) */}
        <header data-scrolled={scrolled || undefined} className="sf-page-header sticky top-0 z-20 px-4 md:px-8 py-3.5 flex items-center justify-between gap-3">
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
              <h2 className="text-modal-title md:text-page-title text-text-primary truncate">
                {isSettings ? 'Configuración' : isMoodle ? 'Moodle' : isHome ? 'Hola, Leo' : isDocuments ? 'Documentos' : isAssistant ? 'Asistente IA' : scopeTitle}
              </h2>
              <p className="text-body-small text-text-muted truncate">
                {isSettings
                  ? 'Se guarda automáticamente'
                  : isMoodle
                    ? describeMoodleSubtitle(moodleConnection.connection, nowDate(), settingsState.settings.timeFormat)
                    : isHome
                      ? describeHomeSubtitle(today, countDueThisWeek(tasks, today))
                      : isDocuments
                        ? 'PDFs de tus materias · solo PDF, sin OCR, ~30 páginas por archivo'
                        : isAssistant
                          ? 'Responde solo con tus PDFs y cita documento y página'
                          : isLoading
                            ? 'Cargando tus tareas…'
                            : firstUse
                              ? 'Todavía no hay tareas'
                              : noResults
                                ? `0 de ${tasks.filter((t) => !t.completed).length} pendientes coinciden`
                                : displayMode === 'board'
                              ? `${scopedTasks.length} tareas · ${computeHomeStats(scopedTasks, today, nowTime).overdue} vencidas · arrastra una tarjeta para cambiar su fecha o completarla`
                              : `${pendingCount} ${pendingCount === 1 ? 'pendiente' : 'pendientes'} · ordenadas por fecha límite`}
              </p>
            </div>
          </div>
          {isTasks && (
            <div className="flex items-center gap-2.5">
              {/* Figma 02/03: solo «Sincronizar Moodle»; crear tareas se hace con «Añadir tarea» del menú lateral. */}
              {moodleConnection.connection?.configured && (
                <button type="button" onClick={() => void moodleSync.sync()} disabled={offline || moodleSync.syncing} aria-busy={moodleSync.syncing} className={`hidden sm:inline-flex ${secondaryButtonClass}`}>
                  <Icon name="refresh" className={moodleSync.syncing ? 'size-4 animate-spin' : 'size-4'} />
                  {moodleSync.syncing ? 'Sincronizando...' : 'Sincronizar Moodle'}
                </button>
              )}
            </div>
          )}
          {isHome && (
            <form
              role="search"
              className="relative hidden w-80 sm:block"
              onSubmit={(e) => {
                e.preventDefault()
                setSection('tasks')
              }}
            >
              <label htmlFor="home-search" className="sr-only">Buscar tareas</label>
              <input id="home-search" type="search" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder="Buscar tareas, documentos…" className={`${surfaceFieldClass} rounded-full pl-9`} />
              <Icon name="search" className="pointer-events-none absolute left-3.5 top-1/2 size-3.5 -translate-y-1/2 text-text-muted" />
            </form>
          )}
          {isDocuments && (
            <button type="button" onClick={() => setUploadHint(true)} className={primaryButtonClass}>
              <Icon name="upload" />
              Subir PDF
            </button>
          )}
          {isAssistant && (
            <button type="button" onClick={() => setAssistantKey((k) => k + 1)} className={secondaryButtonClass}>
              <Icon name="plus" />
              Nueva conversación
            </button>
          )}
          {isMoodle && (
            <button
              type="button"
              onClick={() => void moodleSync.sync()}
              disabled={offline || moodleSync.syncing || !moodleConnection.connection?.configured}
              aria-busy={moodleSync.syncing}
              className={primaryButtonClass}
            >
              <Icon name="refresh" />
              {moodleSync.syncing ? 'Sincronizando...' : 'Sincronizar ahora'}
            </button>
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

          {ruleError && (
            <div role="alert" className={`flex items-center gap-2.5 ${errorBoxClass}`}>
              <span className="min-w-0 flex-1">{ruleError}</span>
              <button type="button" onClick={() => setRuleError('')} className={iconButtonClass} aria-label="Cerrar aviso">
                <Icon name="close" />
              </button>
            </div>
          )}

          {/* El aviso de «tarea creada» solo tiene sentido en Tareas: en otra sección quedaría suelto. */}
          {createdNotice && isTasks && (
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

          {/* Barra de herramientas de Tareas (pantallas 03 y 04): vista + búsqueda a la izquierda;
              filtros por materia y prioridad y orden a la derecha. */}
          {isTasks && (
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-wrap items-center gap-3 lg:flex-nowrap">
                <ViewSwitcher value={displayMode} onChange={setDisplayMode} />
                <div className="relative w-full sm:w-72 lg:w-48 2xl:w-72">
                  <label htmlFor="search" className="sr-only">
                    Buscar tareas
                  </label>
                  <input
                    id="search"
                    ref={searchRef}
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Buscar tareas..."
                    className={`${surfaceFieldClass} rounded-full pl-9 pr-9`}
                  />
                  <Icon name="search" className="size-3.5 text-text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  {/* Atajo visible, como en Figma: «/» enfoca el buscador. */}
                  <kbd className="pointer-events-none absolute right-3 top-1/2 hidden -translate-y-1/2 rounded-xs bg-bg-surface-hover px-1.5 text-badge text-text-muted md:inline">/</kbd>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 lg:flex-nowrap lg:shrink-0">
                <label htmlFor="filter-subject" className="sr-only">
                  Filtrar por materia
                </label>
                <select
                  id="filter-subject"
                  value={scope.type === 'subject' ? scope.id : scope.type === 'noSubject' ? 'none' : 'all'}
                  onChange={(e) => {
                    const value = e.target.value
                    setScope(value === 'all' ? { type: 'all' } : value === 'none' ? { type: 'noSubject' } : { type: 'subject', id: value })
                  }}
                  className={`${surfaceCompactFieldClass} lg:w-40`}
                >
                  <option value="all">Materia: Todas</option>
                  <option value="none">Sin materia</option>
                  {subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
                <label htmlFor="filter-priority" className="sr-only">
                  Filtrar por prioridad
                </label>
                <select id="filter-priority" value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value as Priority | 'all')} className={`${surfaceCompactFieldClass} lg:w-40`}>
                  <option value="all">Prioridad: Todas</option>
                  <option value="high">Prioridad: Alta</option>
                  <option value="medium">Prioridad: Media</option>
                  <option value="low">Prioridad: Baja</option>
                </select>
                <label htmlFor="sort" className="sr-only">
                  Ordenar tareas
                </label>
                <select id="sort" value={sortBy} onChange={(e) => setSortBy(e.target.value as SortOption)} className={`${surfaceCompactFieldClass} lg:w-40`}>
                  <option value="dueDate">Ordenar: Fecha</option>
                  <option value="priority">Ordenar: Prioridad</option>
                  <option value="createdAt">Ordenar: Más recientes</option>
                  <option value="title">Ordenar: Nombre (A-Z)</option>
                </select>
              </div>
            </div>
          )}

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
              initialSection={settingsSection}
            />
          ) : isMoodle ? (
            <MoodlePage
              tasks={tasks}
              subjects={subjects}
              connection={moodleConnection.connection}
              connectionError={moodleConnection.error}
              settings={settingsState.settings}
              view={moodleView}
              reviewTab={reviewTab}
              onChangeReviewTab={setReviewTab}
              onChangeView={setMoodleView}
              syncVersion={moodleSync.version}
              syncError={moodleSync.error}
              syncAnnouncement={moodleSync.announcement}
              onDataChanged={async () => {
                await Promise.all([reloadTasks(), reloadSubjects(), moodleConnection.refresh()])
              }}
              onOpenSettings={() => openSettings('sync')}
            />
          ) : isHome ? (
            isLoading ? (
              <DashboardSkeleton />
            ) : loadFailed ? (
              <ErrorState
                title="No se pudieron cargar tus datos"
                message={offline ? 'No hay conexión con el servidor. Usa «Reintentar» del aviso de arriba.' : errorText}
                onRetry={offline ? undefined : () => void retryLoad()}
                retrying={retrying}
              />
            ) : (
              <HomePage
                tasks={tasks}
                subjects={subjects}
                today={today}
                nowTime={nowTime}
                onToggle={toggleCompleted}
                onEdit={setEditingTask}
                onDelete={handleDeleteTask}
                onOpen={(task) => setViewingTaskId(task.id)}
                onSeeAll={() => {
                  setScope({ type: 'all' })
                  setSection('tasks')
                }}
                onAsk={() => setSection('assistant')}
                subjectsToReview={moodleConnection.connection?.reviewCounts.subject ?? 0}
                onReviewSubjects={() => {
                  setSection('moodle')
                  setMoodleView('review')
                  setReviewTab('subject')
                }}
                historic={historic}
              />
            )
          ) : isDocuments ? (
            <DocumentsPage uploadHint={uploadHint} onUpload={() => setUploadHint(true)} />
          ) : isAssistant ? (
            <AssistantPage key={assistantKey} />
          ) : loadFailed ? (
            <ErrorState
              title="No se pudieron cargar tus tareas"
              message={offline ? 'No hay conexión con el servidor. Usa «Reintentar» del aviso de arriba.' : errorText}
              onRetry={offline ? undefined : () => void retryLoad()}
              retrying={retrying}
            />
          ) : isLoading ? (
            displayMode === 'board' ? <BoardSkeleton /> : displayMode === 'calendar' ? <CalendarSkeleton /> : <TaskListSkeleton />
          ) : firstUse ? (
            <FirstUseState onCreate={() => openCreate()} onConnectMoodle={() => openSettings('sync')} disabled={offline} />
          ) : noResults ? (
            <NoResultsState query={searchQuery} onClear={clearFilters} />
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
                      <Icon name={tab.icon} />
                      {tab.label}
                      {/* Figma: la pestaña activa muestra el recuento; ver cómo se llama la lista. */}
                      {active && <span> · {listTabCounts[tab.filter]}</span>}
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

      {notificationsOpen && (
        <NotificationCenter
          notifications={notificationsState.items}
          loading={notificationsState.loading}
          error={notificationsState.error}
          onMarkAllRead={() => void notificationsState.markAllRead()}
          onMarkRead={(id) => void notificationsState.markRead(id)}
          onClose={() => setNotificationsOpen(false)}
          onOpenSettings={() => {
            setNotificationsOpen(false)
            openSettings('notifications')
          }}
        />
      )}

      {createDraft && (
        <Modal title="Nueva tarea" onClose={() => setCreateDraft(null)}>
          <TaskForm
            initialValues={newTaskValues}
            submitLabel="Crear tarea"
            subjects={subjects}
            onSubmit={handleCreateTask}
            onCancel={() => setCreateDraft(null)}
            onCreateSubject={handleCreateSubjectInline}
          />
        </Modal>
      )}

      {viewingTask && (
        <TaskEditorModal
          key={viewingTask.id}
          task={viewingTask}
          tasks={tasks}
          subjects={subjects}
          today={today}
          onClose={() => setViewingTaskId(null)}
          onSave={handleSaveTask}
          onDelete={(id) => void handleDeleteTask(id)}
          onCreateSubject={handleCreateSubjectInline}
          // «Volver a mi versión» cambió campos de la tarea en el servidor: se vuelve a leer la lista.
          onReverted={() => void reloadTasks()}
          // Tarea anterior / siguiente en el orden de la lista que se está viendo.
          onNavigate={(direction) => {
            const index = visibleTasks.findIndex((t) => t.id === viewingTask.id)
            const target = visibleTasks[index + direction]
            if (target) setViewingTaskId(target.id)
          }}
          hasPrev={visibleTasks.findIndex((t) => t.id === viewingTask.id) > 0}
          hasNext={(() => {
            const index = visibleTasks.findIndex((t) => t.id === viewingTask.id)
            return index >= 0 && index < visibleTasks.length - 1
          })()}
        />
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
