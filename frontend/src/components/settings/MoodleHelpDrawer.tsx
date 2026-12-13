import { useEffect, useRef, useState } from 'react'
import { iconButtonClass } from '../ui'

// =============================================================================
// MoodleHelpDrawer — «Conectar Moodle en 5 pasos» (pantalla 21 de Figma)
// =============================================================================
// Panel lateral con los pasos para obtener la URL del calendario y preguntas
// frecuentes. Se cierra con Esc, con la X o pulsando fuera. El foco entra en el
// panel al abrirlo (botón cerrar) y vuelve al botón que lo abrió al cerrarlo.
// -----------------------------------------------------------------------------

const STEPS: Array<{ title: string; text: string; where: string }> = [
  { title: 'Abre el calendario de Moodle', text: 'Entra a tu aula virtual y abre «Calendario» desde el menú o el bloque Calendario.', where: 'Área personal → Calendario' },
  { title: 'Ve a exportar', text: 'Al final del calendario pulsa «Importar o exportar calendarios» y después «Exportar calendario».', where: 'Importar o exportar calendarios → Exportar calendario' },
  { title: 'Elige qué exportar', text: 'Eventos: «Todos los cursos». Periodo: «Eventos recientes y próximos 60 días».', where: 'Todos los cursos · Recientes y próximos 60 días' },
  { title: 'Copia la URL', text: 'Pulsa «Obtener URL del calendario» y copia el enlace completo. Es personal: no lo compartas.', where: 'Obtener URL del calendario' },
  { title: 'Pégala en StudyFlow y sincroniza', text: 'Pégala en el campo URL, pulsa «Probar conexión» y luego «Sincronizar ahora» en la página Moodle.', where: 'Configuración → Sincronización' },
]

const FAQ: Array<{ q: string; a: string }> = [
  {
    q: '¿Es seguro pegar la URL del calendario?',
    a: 'La URL incluye una clave personal. Trátala como una contraseña: StudyFlow la oculta y nunca la muestra en registros. Si se filtra, cambia tu contraseña de Moodle y la URL anterior dejará de funcionar.',
  },
  {
    q: '¿Cada cuánto se sincroniza?',
    a: 'Al abrir la app (si dejas activado «Sincronizar al abrir la app») y cada vez que pulsas «Sincronizar ahora». No hay sincronización en segundo plano.',
  },
  {
    q: 'Edité una tarea importada y volvió a cambiar. ¿Por qué?',
    a: 'Moodle manda en el título, la descripción, la fecha y la materia: se reemplazan con cada sincronización. La prioridad y si está completada son siempre tuyas.',
  },
  {
    q: '¿Por qué una tarea aparece en «Ya no está en Moodle»?',
    a: 'Porque dejó de venir en el calendario que descargamos. No se borra sola: pasa a Moodle › Revisión para que decidas si la conservas o la descartas (a menos que actives el borrado automático).',
  },
  {
    q: '«Probar conexión» falla. ¿Qué hago?',
    a: 'Comprueba que copiaste el enlace completo (empieza por https:// y trae el token). Si cambiaste tu contraseña de Moodle, genera una URL nueva. Si tu universidad no está disponible, vuelve a intentarlo en unos minutos.',
  },
]

export function MoodleHelpDrawer({ onClose }: { onClose: () => void }) {
  const [open, setOpen] = useState<number | null>(0)
  const closeRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    // Guardamos quién tenía el foco para devolvérselo al cerrar.
    const previous = document.activeElement as HTMLElement | null
    closeRef.current?.focus()
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      previous?.focus()
    }
  }, [onClose])

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-overlay-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <aside role="dialog" aria-modal="true" aria-labelledby="help-title" className="h-full w-full max-w-xl overflow-y-auto bg-bg-surface p-6 shadow-md">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="help-title" className="text-modal-title text-text-primary">
              Conectar Moodle en 5 pasos
            </h2>
            <p className="mt-1 text-body-small text-text-secondary">Cómo obtener la URL de tu calendario y sincronizar tus entregas.</p>
          </div>
          <button ref={closeRef} type="button" onClick={onClose} className={iconButtonClass} aria-label="Cerrar (Esc)" title="Cerrar (Esc)">
            <svg className="size-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <ol className="mt-5 space-y-4">
          {STEPS.map((step, index) => (
            <li key={step.title} className="flex gap-3">
              <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-accent-soft text-count text-accent-text" aria-hidden="true">
                {index + 1}
              </span>
              <div className="min-w-0">
                <p className="text-label-strong text-text-primary">{step.title}</p>
                <p className="mt-0.5 text-body-small text-text-secondary">{step.text}</p>
                <span className="mt-1.5 inline-block rounded-sm bg-bg-surface-hover px-2 py-1 text-badge text-text-secondary">{step.where}</span>
              </div>
            </li>
          ))}
        </ol>

        <h3 className="mb-1 mt-7 text-overline uppercase text-text-muted">Preguntas frecuentes</h3>
        <div>
          {FAQ.map((item, index) => {
            const expanded = open === index
            return (
              <div key={item.q} className="border-b border-border-subtle">
                <h4>
                  <button
                    type="button"
                    aria-expanded={expanded}
                    aria-controls={`faq-${index}`}
                    onClick={() => setOpen(expanded ? null : index)}
                    className="flex min-h-11 w-full items-center justify-between gap-3 py-3 text-left text-label text-text-primary"
                  >
                    {item.q}
                    <svg className={`size-4 shrink-0 text-text-secondary transition-transform ${expanded ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                    </svg>
                  </button>
                </h4>
                <p id={`faq-${index}`} hidden={!expanded} className="pb-3 text-body-small text-text-secondary">
                  {item.a}
                </p>
              </div>
            )
          })}
        </div>
      </aside>
    </div>
  )
}
