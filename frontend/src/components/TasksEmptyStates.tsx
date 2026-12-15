import { Icon } from './Icon'
import { primaryButtonClass, secondaryButtonClass } from './ui'

// =============================================================================
// Estados vacíos de Tareas — «Sin tareas (primer uso)» (pantalla 48) y «Búsqueda sin resultados» (49)
// =============================================================================
// Son DOS situaciones distintas y no deben confundirse (hallazgo de la QA de persistencia: una búsqueda sin
// coincidencias decía «No tienes tareas pendientes. Buen momento para planificar la semana», como si no
// hubiera nada que hacer):
//   · primer uso: la cuenta no tiene NINGUNA tarea → invita a crear la primera o a conectar Moodle.
//   · sin resultados: hay tareas, pero la búsqueda o los filtros no coinciden con ninguna → dice qué se buscó
//     y ofrece quitar la búsqueda y los filtros.
// -----------------------------------------------------------------------------

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mx-auto mt-16 flex max-w-md flex-col items-center rounded-lg border border-dashed border-border-strong px-8 py-10 text-center sf-fade-in">
      <span className="flex size-10 items-center justify-center rounded-full bg-bg-surface-hover text-text-secondary">
        <Icon name="list" className="size-5" />
      </span>
      <h3 className="mt-4 text-label-strong text-text-primary">{title}</h3>
      {children}
    </div>
  )
}

export function FirstUseState({ onCreate, onConnectMoodle, disabled }: { onCreate: () => void; onConnectMoodle: () => void; disabled: boolean }) {
  return (
    <div>
      <Card title="Aún no tienes tareas">
        <p className="mt-1.5 text-body-small text-text-secondary">Crea tu primera tarea o conecta Moodle para traer tus entregas automáticamente.</p>
        <button type="button" onClick={onCreate} disabled={disabled} className={`mt-4 ${primaryButtonClass}`}>
          <Icon name="plus" />
          Nueva tarea
        </button>
      </Card>
      <div className="mt-3 text-center">
        <button type="button" onClick={onConnectMoodle} className="text-label-small text-text-secondary hover:text-accent-text">
          Conectar Moodle
        </button>
      </div>
    </div>
  )
}

export function NoResultsState({ query, onClear }: { query: string; onClear: () => void }) {
  const q = query.trim()
  return (
    <Card title={q ? `Sin resultados para «${q}»` : 'Sin resultados con estos filtros'}>
      <p className="mt-1.5 text-body-small text-text-secondary">
        {q ? 'Prueba con otra palabra o quita los filtros para buscar también en las demás tareas.' : 'Ninguna tarea coincide con la materia o la prioridad elegidas.'}
      </p>
      <button type="button" onClick={onClear} className={`mt-4 ${secondaryButtonClass}`}>
        Limpiar búsqueda y filtros
      </button>
    </Card>
  )
}
