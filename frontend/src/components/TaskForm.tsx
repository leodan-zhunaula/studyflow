import { useState } from "react";
import type { FormEvent } from "react";
import type { Priority, Subject, TaskFormValues } from "../types";

// =============================================================================
// TaskForm — formulario para CREAR y para EDITAR
// =============================================================================
// PROPS: son los "parámetros" de un componente; el componente padre se las pasa
// como atributos: <TaskForm onSubmit={...} />. Son de SOLO LECTURA: un
// componente nunca modifica sus props.
//
// Con TypeScript describimos las props con una interface. Fíjate en que
// `onCancel` termina en `?`: significa OPCIONAL (puede no venir).
interface TaskFormProps {
  // Datos con los que arranca el formulario (vacíos al crear, los de la
  // tarea al editar).
  initialValues: TaskFormValues;
  // Texto del botón de enviar: "Agregar tarea" o "Guardar cambios".
  submitLabel: string;
  // Materias para el <select>; ahora vienen de la API a través de App.
  subjects: Subject[];
  // `onSubmit` es una FUNCIÓN que recibe el padre. Su tipo se lee:
  // "una función que recibe TaskFormValues y devuelve una PROMESA de boolean"
  // (true si el servidor guardó la tarea). Así el formulario no sabe si está
  // creando o editando: solo avisa "me enviaron estos datos" y el padre decide.
  onSubmit: (values: TaskFormValues) => Promise<boolean>;
  onCancel?: () => void;
}

export function TaskForm({
  initialValues,
  submitLabel,
  subjects,
  onSubmit,
  onCancel,
}: TaskFormProps) {
  // Un formulario "controlado": React es la fuente de verdad de lo que hay en
  // cada campo. Cada input muestra `values.algo` y, al escribir, actualiza el
  // estado. Un solo useState con un objeto evita tener cinco useState sueltos.
  const [values, setValues] = useState<TaskFormValues>(initialValues);
  const [error, setError] = useState("");
  // true mientras esperamos al servidor: desactiva el botón para evitar que un
  // doble clic cree la tarea dos veces.
  const [submitting, setSubmitting] = useState(false);

  // Función genérica para cambiar UN campo del objeto.
  // `K extends keyof TaskFormValues`: K debe ser el nombre de una propiedad
  // existente ('title', 'priority'...). Y `values[K]` hace que el valor tenga
  // el tipo correcto para ESA propiedad: no puedes poner un número en `title`
  // ni 'urgente' en `priority`. Si te parece raro ahora, está bien: vuelve a
  // esto cuando termines el README.
  function setField<K extends keyof TaskFormValues>(
    field: K,
    value: TaskFormValues[K],
  ) {
    // Copiamos el objeto anterior y reemplazamos solo un campo (inmutabilidad).
    // `[field]: value` usa el nombre del campo como clave dinámica.
    setValues((prev) => ({ ...prev, [field]: value }));
  }

  // `FormEvent` es el tipo del evento "submit" del formulario.
  // `async` porque esperamos (`await`) la respuesta del servidor.
  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    // Por defecto el navegador recarga la página al enviar un <form>;
    // preventDefault() lo evita (si recargara, perderíamos el estado).
    event.preventDefault();

    // Validación mínima: heurística de Nielsen "prevención de errores".
    if (values.title.trim() === "") {
      setError("El título es obligatorio.");
      return;
    }
    setError("");
    setSubmitting(true);
    const ok = await onSubmit({ ...values, title: values.title.trim() });
    setSubmitting(false);
    // Solo limpiamos el formulario si el servidor guardó la tarea. Si falló,
    // conservamos lo escrito para que el usuario no tenga que repetirlo.
    // (Al editar con éxito, App cierra el formulario de todos modos.)
    if (ok) setValues(initialValues);
  }

  return (
    // Clases Tailwind: cada clase hace UNA cosa. `space-y-3` separa los hijos
    // verticalmente, `rounded-lg` redondea las esquinas, `border` pone borde,
    // `bg-white` fondo blanco, `p-4` relleno (padding) interno.
    <form
      onSubmit={handleSubmit}
      className="space-y-3 rounded-lg border border-slate-200 bg-white p-4 shadow-sm"
    >
      <div>
        <label
          htmlFor="title"
          className="block text-sm font-medium text-slate-700"
        >
          Título
        </label>
        <input
          id="title"
          type="text"
          value={values.title}
          // `onChange` se dispara en cada tecla. `event.target.value` es el
          // texto actual del input.
          onChange={(event) => setField("title", event.target.value)}
          className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
          placeholder="Ej.: Entregar el proyecto final"
        />
        {/* `error && ...`: si error es un texto vacío no se muestra nada;
            si tiene texto, se muestra el mensaje. */}
        {error && <p className="mt-1 text-sm text-red-600">{error}</p>}
      </div>

      <div>
        <label
          htmlFor="description"
          className="block text-sm font-medium text-slate-700"
        >
          Descripción (opcional)
        </label>
        <textarea
          id="description"
          value={values.description}
          onChange={(event) => setField("description", event.target.value)}
          rows={2}
          className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
        />
      </div>

      {/* En pantallas pequeñas los campos van en una columna; desde `sm:`
          (≥640 px) pasan a 3 columnas. Así es responsive "mobile first":
          lo base es para celular y los prefijos (sm:, md:) amplían. */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div>
          <label
            htmlFor="subject"
            className="block text-sm font-medium text-slate-700"
          >
            Materia
          </label>
          <select
            id="subject"
            value={values.subjectId}
            onChange={(event) => setField("subjectId", event.target.value)}
            className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            {/* `map` convierte cada materia en un <option>. Toda lista
                renderizada necesita `key`: un identificador ESTABLE y único
                que ayuda a React a saber qué elemento cambió. Usa el id, no
                el índice del array. */}
            {subjects.map((subject) => (
              <option key={subject.id} value={subject.id}>
                {subject.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="priority"
            className="block text-sm font-medium text-slate-700"
          >
            Prioridad
          </label>
          <select
            id="priority"
            value={values.priority}
            // `as Priority` es una "aserción de tipo": le decimos a TypeScript
            // "confía en mí, este texto es uno de los tres valores válidos".
            // Aquí es seguro porque las únicas <option> son esas tres. Úsala
            // con cuidado: desactiva la protección del compilador.
            onChange={(event) =>
              setField("priority", event.target.value as Priority)
            }
            className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="low">Baja</option>
            <option value="medium">Media</option>
            <option value="high">Alta</option>
          </select>
        </div>

        <div>
          <label
            htmlFor="dueDate"
            className="block text-sm font-medium text-slate-700"
          >
            Fecha límite
          </label>
          <input
            id="dueDate"
            type="date"
            // Un <input> no acepta null, así que lo convertimos a '' al
            // mostrarlo y de vuelta a null al guardar. `??` significa:
            // "si lo de la izquierda es null/undefined, usa lo de la derecha".
            value={values.dueDate ?? ""}
            onChange={(event) =>
              setField("dueDate", event.target.value || null)
            }
            className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
      </div>

      <div className="flex gap-2">
        <button
          type="submit"
          disabled={submitting}
          className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {submitting ? "Guardando..." : submitLabel}
        </button>
        {/* Solo mostramos "Cancelar" si el padre nos pasó la función. */}
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancelar
          </button>
        )}
      </div>
    </form>
  );
}
