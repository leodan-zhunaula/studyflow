import { useState } from 'react'
import { TaskForm } from './components/TaskForm'
import { TaskList } from './components/TaskList'
import { SUBJECTS } from './data/subjects'
import { useTasks } from './hooks/useTasks'
import type { Task, TaskFormValues } from './types'

// Valores con los que arranca el formulario al CREAR una tarea.
const EMPTY_FORM: TaskFormValues = {
  title: '',
  description: '',
  subjectId: SUBJECTS[0].id,
  priority: 'medium',
  dueDate: null,
}

// =============================================================================
// App — componente raíz: conecta el hook con los componentes
// =============================================================================
export default function App() {
  // Toda la lógica de tareas viene del hook que escribimos.
  const { tasks, addTask, updateTask, toggleCompleted, deleteTask } = useTasks()

  // ¿Qué tarea se está editando ahora? `Task | null`: o una tarea, o ninguna.
  // Este estado es de la INTERFAZ (no es un dato del negocio), por eso vive
  // aquí y no dentro de useTasks.
  const [editingTask, setEditingTask] = useState<Task | null>(null)

  function handleSubmit(values: TaskFormValues) {
    if (editingTask) {
      updateTask(editingTask.id, values)
      setEditingTask(null) // salir del modo edición
    } else {
      addTask(values)
    }
  }

  function handleDelete(id: string) {
    // `confirm` es una ventana del navegador. Confirmar acciones destructivas
    // es la heurística de Nielsen "prevención de errores". (Podrías hacer
    // algo más bonito como ejercicio.)
    if (window.confirm('¿Seguro que quieres borrar esta tarea?')) {
      deleteTask(id)
      // Si borramos justo la tarea que se estaba editando, cerramos el editor.
      if (editingTask?.id === id) setEditingTask(null)
    }
  }

  return (
    <div className="min-h-screen bg-slate-50">
      {/* `max-w-2xl mx-auto` centra el contenido con un ancho máximo;
          `px-4` deja un margen lateral cómodo en el celular. */}
      <main className="mx-auto max-w-2xl space-y-6 px-4 py-8">
        <h1 className="text-2xl font-bold text-slate-900">StudyFlow</h1>

        <section>
          <h2 className="mb-2 text-lg font-semibold text-slate-800">
            {editingTask ? 'Editar tarea' : 'Nueva tarea'}
          </h2>
          {/* `key` TAMBIÉN sirve para reiniciar un componente: cuando la key
              cambia, React destruye el formulario y crea uno nuevo, con su
              estado inicial. Así, al pulsar "Editar" en otra tarea, el
              formulario se rellena con los datos nuevos. Sin esto, useState
              solo usaría initialValues la PRIMERA vez y se vería la tarea
              anterior. Pruébalo: quita la key y mira qué pasa. */}
          <TaskForm
            key={editingTask?.id ?? 'new'}
            initialValues={editingTask ?? EMPTY_FORM}
            submitLabel={editingTask ? 'Guardar cambios' : 'Agregar tarea'}
            onSubmit={handleSubmit}
            onCancel={editingTask ? () => setEditingTask(null) : undefined}
          />
        </section>

        <section>
          <h2 className="mb-2 text-lg font-semibold text-slate-800">Mis tareas</h2>
          <TaskList
            tasks={tasks}
            onToggle={toggleCompleted}
            onEdit={setEditingTask}
            onDelete={handleDelete}
          />
        </section>
      </main>
    </div>
  )
}
