import { useState, useMemo } from 'react'
import { Sidebar } from './components/Sidebar'
import type { ViewType } from './components/Sidebar'
import { TaskList } from './components/TaskList'
import { TaskForm } from './components/TaskForm'
import { SubjectModal } from './components/SubjectModal'
import { useSubjects } from './hooks/useSubjects'
import { useTasks } from './hooks/useTasks'
import type { Priority, Subject, Task, TaskFormValues } from './types'
import { isOverdue, isToday, isUpcoming } from './utils/date'

type SortOption = 'dueDate' | 'priority' | 'createdAt' | 'title'

export default function App() {
  const { tasks, loading, error, addTask, updateTask, toggleCompleted, deleteTask } = useTasks()
  const {
    subjects,
    loading: subjectsLoading,
    error: subjectsError,
    addSubject,
    updateSubject,
    deleteSubject,
  } = useSubjects()

  // Interfaz / Navegación
  const [currentView, setCurrentView] = useState<ViewType>('inbox')
  const [searchQuery, setSearchQuery] = useState('')
  const [sortBy, setSortBy] = useState<SortOption>('dueDate')
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false)

  // Modales y formularios
  const [isInlineAddOpen, setIsInlineAddOpen] = useState(false)
  const [editingTask, setEditingTask] = useState<Task | null>(null)
  const [isSubjectModalOpen, setIsSubjectModalOpen] = useState(false)
  const [subjectToEdit, setSubjectToEdit] = useState<Subject | null>(null)

  // --- CÁLCULO DE CONTADORES ---
  const counts = useMemo(() => {
    let inbox = 0
    let today = 0
    let upcoming = 0
    let overdue = 0
    let completed = 0
    const bySubject: Record<string, number> = {}
    const byPriority: Record<Priority, number> = { high: 0, medium: 0, low: 0 }

    for (const task of tasks) {
      if (task.completed) {
        completed++
      } else {
        inbox++
        if (isToday(task.dueDate)) today++
        if (isUpcoming(task.dueDate)) upcoming++
        if (isOverdue(task.dueDate, task.completed)) overdue++

        bySubject[task.subjectId] = (bySubject[task.subjectId] || 0) + 1
        byPriority[task.priority] = (byPriority[task.priority] || 0) + 1
      }
    }

    return { inbox, today, upcoming, overdue, completed, bySubject, byPriority }
  }, [tasks])

  // --- FILTRADO Y ORDENACIÓN ---
  const filteredTasks = useMemo(() => {
    return tasks
      .filter((task) => {
        // 1. Filtro por vista actual
        if (currentView === 'inbox') {
          return !task.completed
        }
        if (currentView === 'today') {
          return isToday(task.dueDate) && !task.completed
        }
        if (currentView === 'upcoming') {
          return isUpcoming(task.dueDate) && !task.completed
        }
        if (currentView === 'overdue') {
          return isOverdue(task.dueDate, task.completed)
        }
        if (currentView === 'completed') {
          return task.completed
        }
        if (typeof currentView === 'object') {
          if ('id' in currentView) {
            return task.subjectId === currentView.id && !task.completed
          }
          if ('priority' in currentView) {
            return task.priority === currentView.priority && !task.completed
          }
        }
        return true
      })
      .filter((task) => {
        // 2. Filtro por búsqueda de texto
        if (!searchQuery.trim()) return true
        const q = searchQuery.toLowerCase()
        return (
          task.title.toLowerCase().includes(q) ||
          task.description.toLowerCase().includes(q)
        )
      })
      .sort((a, b) => {
        // 3. Ordenación
        if (sortBy === 'dueDate') {
          if (!a.dueDate) return 1
          if (!b.dueDate) return -1
          return a.dueDate.localeCompare(b.dueDate)
        }
        if (sortBy === 'priority') {
          const weights: Record<Priority, number> = { high: 3, medium: 2, low: 1 }
          return weights[b.priority] - weights[a.priority]
        }
        if (sortBy === 'title') {
          return a.title.localeCompare(b.title)
        }
        // 'createdAt'
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      })
  }, [tasks, currentView, searchQuery, sortBy])

  // Título e información de la vista actual
  const currentViewDetails = useMemo(() => {
    if (currentView === 'inbox') {
      return { title: 'Bandeja de Entrada', desc: 'Todas tus tareas pendientes organizadas en un solo lugar.' }
    }
    if (currentView === 'today') {
      return { title: 'Tareas de Hoy', desc: 'Lo que vence hoy o requiere tu atención inmediata.' }
    }
    if (currentView === 'upcoming') {
      return { title: 'Próximas Tareas', desc: 'Planifica tus actividades para los próximos días.' }
    }
    if (currentView === 'overdue') {
      return { title: 'Tareas Vencidas', desc: 'Tareas con fecha límite expirada pendientes de completar.' }
    }
    if (currentView === 'completed') {
      return { title: 'Tareas Completadas', desc: 'Historial de metas y tareas completadas con éxito.' }
    }
    if (typeof currentView === 'object') {
      if ('id' in currentView) {
        const sub = subjects.find((s) => s.id === currentView.id)
        return {
          title: sub ? sub.name : 'Etiqueta',
          desc: `Tareas agrupadas bajo la materia o etiqueta ${sub?.name ?? ''}.`,
          badge: sub,
        }
      }
      if ('priority' in currentView) {
        const labels: Record<Priority, string> = { high: 'Alta', medium: 'Media', low: 'Baja' }
        return {
          title: `Prioridad ${labels[currentView.priority]}`,
          desc: `Tareas filtradas por prioridad ${labels[currentView.priority].toLowerCase()}.`,
        }
      }
    }
    return { title: 'Tareas', desc: '' }
  }, [currentView, subjects])

  // --- ACCIONES CRUD ---
  async function handleCreateTask(values: TaskFormValues): Promise<boolean> {
    const ok = await addTask(values)
    if (ok) setIsInlineAddOpen(false)
    return ok
  }

  async function handleUpdateTask(values: TaskFormValues): Promise<boolean> {
    if (!editingTask) return false
    const ok = await updateTask(editingTask.id, values)
    if (ok) setEditingTask(null)
    return ok
  }

  async function handleDeleteTask(id: string) {
    if (window.confirm('¿Seguro que deseas eliminar esta tarea?')) {
      await deleteTask(id)
      if (editingTask?.id === id) setEditingTask(null)
    }
  }

  async function handleSaveSubject(data: { name: string; color: string }): Promise<boolean> {
    if (subjectToEdit) {
      return updateSubject(subjectToEdit.id, data)
    }
    return addSubject(data)
  }

  async function handleDeleteSubject(id: string) {
    const sub = subjects.find((s) => s.id === id)
    const taskCount = counts.bySubject[id] ?? 0
    const msg = taskCount > 0
      ? `La etiqueta "${sub?.name}" tiene ${taskCount} tarea(s) asociada(s). ¿Seguro que deseas borrarla?`
      : `¿Seguro que deseas borrar la etiqueta "${sub?.name}"?`

    if (window.confirm(msg)) {
      await deleteSubject(id)
      if (typeof currentView === 'object' && 'id' in currentView && currentView.id === id) {
        setCurrentView('inbox')
      }
    }
  }

  const defaultSubjectId = typeof currentView === 'object' && 'id' in currentView
    ? currentView.id
    : subjects[0]?.id ?? ''

  const emptyFormValues: TaskFormValues = useMemo(() => ({
    title: '',
    description: '',
    subjectId: defaultSubjectId,
    priority: typeof currentView === 'object' && 'priority' in currentView ? currentView.priority : 'medium',
    dueDate: null,
  }), [defaultSubjectId, currentView])

  const errorText = error || subjectsError

  return (
    <div className="min-h-screen bg-[#070b14] text-slate-100 flex flex-col md:flex-row font-sans selection:bg-cyan-500/30 selection:text-cyan-200">
      {/* Background radial glow effect */}
      <div className="fixed inset-0 pointer-events-none bg-[radial-gradient(ellipse_80%_80%_at_50%_-20%,rgba(14,165,233,0.12),rgba(255,255,255,0))]" />

      {/* Sidebar Component */}
      <Sidebar
        currentView={currentView}
        onSelectView={setCurrentView}
        counts={counts}
        subjects={subjects}
        onOpenNewTask={() => setIsInlineAddOpen(true)}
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

      {/* Main Content Area */}
      <main className="flex-1 min-w-0 flex flex-col min-h-screen relative z-10">
        {/* Top Header / App Bar */}
        <header className="sticky top-0 z-20 bg-slate-950/70 backdrop-blur-2xl border-b border-white/[0.08] px-4 md:px-8 py-3.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            {/* Mobile menu toggle */}
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              className="md:hidden p-2 rounded-xl text-slate-400 hover:text-white hover:bg-white/[0.08] transition-colors"
              aria-label="Abrir menú"
            >
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>

            <div>
              <h2 className="text-lg md:text-xl font-bold tracking-tight text-white flex items-center gap-2.5 truncate">
                {currentViewDetails.title}
                <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-white/[0.05] border border-white/10 text-slate-400">
                  {filteredTasks.length}
                </span>
              </h2>
            </div>
          </div>

          {/* Quick Search & Sort Bar */}
          <div className="flex items-center gap-2.5">
            {/* Search Input */}
            <div className="relative hidden sm:block w-48 md:w-64">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar tareas..."
                className="w-full rounded-xl bg-white/[0.04] border border-white/10 pl-8 pr-3 py-1.5 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-cyan-500/50 focus:border-cyan-400 transition-all"
              />
              <svg
                className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
            </div>

            {/* Sort Selector */}
            <div className="relative">
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortOption)}
                className="rounded-xl bg-white/[0.04] border border-white/10 px-3 py-1.5 text-xs text-slate-300 focus:outline-none focus:ring-1 focus:ring-cyan-500/50 focus:border-cyan-400"
                title="Ordenar tareas"
              >
                <option value="dueDate" className="bg-slate-900 text-slate-200">Por fecha límite</option>
                <option value="priority" className="bg-slate-900 text-slate-200">Por prioridad</option>
                <option value="createdAt" className="bg-slate-900 text-slate-200">Por fecha de creación</option>
                <option value="title" className="bg-slate-900 text-slate-200">Por nombre (A-Z)</option>
              </select>
            </div>
          </div>
        </header>

        {/* Scrollable Main Body */}
        <div className="flex-1 px-4 md:px-8 py-6 max-w-4xl w-full mx-auto space-y-6">
          {/* Error Banner */}
          {errorText && (
            <div role="alert" className="rounded-2xl border border-rose-500/30 bg-rose-500/10 backdrop-blur-xl p-4 text-xs text-rose-300 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <svg className="w-4 h-4 text-rose-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
                <span>{errorText}</span>
              </div>
            </div>
          )}

          {/* View Description Subtitle */}
          <div className="flex items-center justify-between">
            <p className="text-xs text-slate-400">{currentViewDetails.desc}</p>
          </div>

          {/* Quick Inline Task Adder */}
          {isInlineAddOpen ? (
            <div className="mb-4">
              <TaskForm
                initialValues={emptyFormValues}
                submitLabel="Añadir tarea"
                subjects={subjects}
                onSubmit={handleCreateTask}
                onCancel={() => setIsInlineAddOpen(false)}
                isInline
              />
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setIsInlineAddOpen(true)}
              className="w-full group flex items-center gap-2.5 py-3 px-4 rounded-2xl border border-dashed border-white/[0.12] hover:border-cyan-500/40 bg-white/[0.015] hover:bg-white/[0.04] text-xs font-medium text-slate-400 hover:text-cyan-300 transition-all cursor-pointer backdrop-blur-sm"
            >
              <span className="w-5 h-5 rounded-full border border-dashed border-slate-500 group-hover:border-cyan-400 flex items-center justify-center text-xs">
                +
              </span>
              <span>Añadir una tarea a {currentViewDetails.title}...</span>
            </button>
          )}

          {/* Task List */}
          <section>
            {loading || subjectsLoading ? (
              <div className="py-16 text-center text-xs text-slate-500 flex flex-col items-center gap-2">
                <svg className="animate-spin w-5 h-5 text-cyan-400" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                </svg>
                <span>Sincronizando con la API en memoria...</span>
              </div>
            ) : (
              <TaskList
                tasks={filteredTasks}
                subjects={subjects}
                onToggle={toggleCompleted}
                onEdit={setEditingTask}
                onDelete={handleDeleteTask}
                onQuickAdd={() => setIsInlineAddOpen(true)}
              />
            )}
          </section>
        </div>
      </main>

      {/* Edit Task Modal */}
      {editingTask && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md">
          <div className="w-full max-w-lg">
            <div className="mb-2 flex items-center justify-between text-xs text-slate-400 px-1">
              <span className="font-semibold uppercase tracking-wider text-cyan-400">Modo Edición</span>
            </div>
            <TaskForm
              key={editingTask.id}
              initialValues={editingTask}
              submitLabel="Guardar cambios"
              subjects={subjects}
              onSubmit={handleUpdateTask}
              onCancel={() => setEditingTask(null)}
            />
          </div>
        </div>
      )}

      {/* Subject / Etiqueta Modal */}
      <SubjectModal
        key={subjectToEdit?.id ?? 'new'}
        isOpen={isSubjectModalOpen}
        onClose={() => {
          setIsSubjectModalOpen(false)
          setSubjectToEdit(null)
        }}
        subjectToEdit={subjectToEdit}
        onSave={handleSaveSubject}
      />
    </div>
  )
}
