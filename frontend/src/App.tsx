import { useState } from 'react'
import { TaskForm } from './components/TaskForm'
import { TaskList } from './components/TaskList'
import { useSubjects } from './hooks/useSubjects'
import { useTasks } from './hooks/useTasks'
import type { Subject, Task, TaskFormValues } from './types'

// Valores con los que arranca el formulario al CREAR una tarea. Es una función
// porque la materia por defecto depende de las materias que llegan de la API.
function emptyForm(subjects: Subject[]): TaskFormValues {
  return {
    title: '',
    description: '',
    subjectId: subjects[0]?.id ?? '',
    priority: 'medium',
    dueDate: null,
  }
}

// =============================================================================
// App — componente raíz: conecta los hooks con los componentes
// =============================================================================
export default function App() {
  // Toda la lógica de tareas y materias viene de los hooks (que hablan con la API).
  const { tasks, loading, error, addTask, updateTask, toggleCompleted, deleteTask } = useTasks()
  const { subjects, loading: subjectsLoading, error: subjectsError } = useSubjects()

  // ¿Qué tarea se está editando ahora? `Task | null`: o una tarea, o ninguna.
  // Este estado es de la INTERFAZ (no es un dato del negocio), por eso vive
  // aquí y no dentro de useTasks.
  const [editingTask, setEditingTask] = useState<Task | null>(null)

  // Devuelve la promesa de addTask/updateTask para que el formulario sepa si
  // debe limpiarse (true) o conservar lo escrito (false).
  async function handleSubmit(values: TaskFormValues) {
    if (editingTask) {
      const ok = await updateTask(editingTask.id, values)
      if (ok) setEditingTask(null) // salir del modo edición solo si se guardó
      return ok
    }
    return addTask(values)
  }

  async function handleDelete(id: string) {
    // `confirm` es una ventana del navegador. Confirmar acciones destructivas
    // es la heurística de Nielsen "prevención de errores".
    if (!window.confirm('¿Seguro que quieres borrar esta tarea?')) return

    const ok = await deleteTask(id)
    // Si borramos justo la tarea que se estaba editando, cerramos el editor.
    if (ok && editingTask?.id === id) setEditingTask(null)
  }

  // Un solo mensaje para el usuario, venga de donde venga el error.
  const errorText = error || subjectsError

  return (
    <div className="min-h-screen bg-slate-50">
      {/* `max-w-2xl mx-auto` centra el contenido con un ancho máximo;
          `px-4` deja un margen lateral cómodo en el celular. */}
      <main className="mx-auto max-w-2xl space-y-6 px-4 py-8">
        <h1 className="text-2xl font-bold text-slate-900">StudyFlow</h1>

        {/* `role="alert"` hace que los lectores de pantalla anuncien el error. */}
        {errorText && (
          <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {errorText}
          </p>
        )}

        <section>
          <h2 className="mb-2 text-lg font-semibold text-slate-800">
            {editingTask ? 'Editar tarea' : 'Nueva tarea'}
          </h2>
          {/* El formulario necesita las materias para su <select> y su valor
              inicial, así que esperamos a tenerlas antes de dibujarlo. */}
          {subjectsLoading ? (
            <p className="text-sm text-slate-500">Cargando materias...</p>
          ) : subjects.length === 0 ? (
            <p className="text-sm text-slate-500">No hay materias disponibles para crear tareas.</p>
          ) : (
            // `key` TAMBIÉN sirve para reiniciar un componente: cuando la key
            // cambia, React destruye el formulario y crea uno nuevo con su
            // estado inicial. Así, al pulsar "Editar" en otra tarea, el
            // formulario se rellena con los datos nuevos.
            <TaskForm
              key={editingTask?.id ?? 'new'}
              initialValues={editingTask ?? emptyForm(subjects)}
              submitLabel={editingTask ? 'Guardar cambios' : 'Agregar tarea'}
              subjects={subjects}
              onSubmit={handleSubmit}
              onCancel={editingTask ? () => setEditingTask(null) : undefined}
            />
          )}
        </section>

        <section>
          <h2 className="mb-2 text-lg font-semibold text-slate-800">Mis tareas</h2>
          {loading ? (
            <p className="text-sm text-slate-500">Cargando tareas...</p>
          ) : (
            <TaskList
              tasks={tasks}
              subjects={subjects}
              onToggle={toggleCompleted}
              onEdit={setEditingTask}
              onDelete={handleDelete}
            />
          )}
        </section>
      </main>
    </div>
  )
}
