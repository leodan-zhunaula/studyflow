import { useId, useRef, useState } from 'react'
import type { KeyboardEvent, ReactNode } from 'react'
import { Icon } from './Icon'
import { Popover } from './Popover'

// =============================================================================
// Combo — selector de opciones fijas (organismo «Combo» del design system v0.5)
// =============================================================================
// Para listas CORTAS y cerradas en las que no se escribe: prioridad, formato de hora, cuánto
// antes avisar… Si la lista crece o hay que crear una opción, usa `Combobox`.
//
// Frente a un <select> nativo gana dos cosas que Figma pide: una descripción por opción y el
// estilo de los temas. A cambio hay que reproducir a mano lo que el navegador ya hacía: el
// teclado y los roles. Sigue el patrón ARIA «listbox con botón»: <button aria-haspopup="listbox">
// y <ul role="listbox"> con <li role="option" aria-selected>.
//
// Teclado: ↑/↓ mueven, Enter elige, Esc cierra sin cambiar y una letra salta a la primera
// opción que empieza por ella.
// -----------------------------------------------------------------------------

export interface ComboOption<T extends string> {
  id: T
  label: string
  // Segunda línea de la opción (Figma 71 y 73): para qué sirve cada una.
  description?: string
  dotClass?: string
}

interface ComboProps<T extends string> {
  id: string
  value: T
  options: Array<ComboOption<T>>
  onChange: (value: T) => void
  // Nombre accesible del control cuando no hay un <label> visible asociado.
  label: string
  // Texto de ayuda al pie de la lista.
  footer?: ReactNode
  disabled?: boolean
  // Icono a la izquierda del valor en el botón.
  icon?: ReactNode
  className?: string
}

export function Combo<T extends string>({ id, value, options, onChange, label, footer, disabled = false, icon, className = '' }: ComboProps<T>) {
  const listId = useId()
  const trigger = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(() => Math.max(0, options.findIndex((o) => o.id === value)))

  const selected = options.find((o) => o.id === value)

  function openList() {
    setActive(Math.max(0, options.findIndex((o) => o.id === value)))
    setOpen(true)
  }

  function choose(index: number) {
    const option = options[index]
    if (!option) return
    onChange(option.id)
    setOpen(false)
    trigger.current?.focus()
  }

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (!open) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(event.key)) {
        event.preventDefault()
        openList()
      }
      return
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      const delta = event.key === 'ArrowDown' ? 1 : -1
      setActive((i) => (i + delta + options.length) % options.length)
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      choose(active)
    } else if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      setOpen(false)
    } else if (/^[a-záéíóúñ0-9]$/i.test(event.key)) {
      // Salto por letra, como en un <select> nativo.
      const from = options.findIndex((o, i) => i > active && o.label.toLowerCase().startsWith(event.key.toLowerCase()))
      const found = from >= 0 ? from : options.findIndex((o) => o.label.toLowerCase().startsWith(event.key.toLowerCase()))
      if (found >= 0) setActive(found)
    }
  }

  return (
    <>
      <button
        ref={trigger}
        id={id}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-label={label}
        disabled={disabled}
        onClick={() => (open ? setOpen(false) : openList())}
        onKeyDown={onKeyDown}
        className={`inline-flex min-h-11 items-center gap-2 rounded-sm border border-border-field bg-bg-surface px-3 py-2.5 text-body text-text-primary transition-colors hover:bg-bg-surface-hover disabled:opacity-70 md:min-h-0 ${
          open ? 'border-accent-default' : ''
        } ${className}`}
      >
        {icon}
        {selected?.dotClass && <span className={`size-2 shrink-0 rounded-full ${selected.dotClass}`} />}
        <span className="truncate">{selected?.label ?? ''}</span>
        <Icon name={open ? 'chevronUp' : 'chevronDown'} className="ml-auto size-4 shrink-0 text-text-secondary" />
      </button>

      {open && (
        <Popover anchor={trigger} onClose={() => setOpen(false)} width={280} label={label}>
          <ul id={listId} role="listbox" aria-label={label} className="max-h-60 overflow-y-auto p-1.5">
            {options.map((option, index) => {
              const isSelected = option.id === value
              return (
                <li
                  key={option.id}
                  role="option"
                  aria-selected={isSelected}
                  onMouseDown={(e) => {
                    e.preventDefault()
                    choose(index)
                  }}
                  onMouseEnter={() => setActive(index)}
                  className={`flex min-h-11 cursor-pointer items-start gap-2.5 rounded-md px-3 py-2 md:min-h-0 ${
                    index === active ? 'bg-accent-soft' : ''
                  }`}
                >
                  {option.dotClass && <span className={`mt-1.5 size-2 shrink-0 rounded-full ${option.dotClass}`} />}
                  <span className="min-w-0 flex-1">
                    <span className={`block text-body ${isSelected ? 'text-label-strong text-accent-text' : 'text-text-primary'}`}>{option.label}</span>
                    {option.description && <span className="block text-body-small text-text-secondary">{option.description}</span>}
                  </span>
                  {isSelected && <Icon name="check" className="mt-0.5 size-4 shrink-0 text-accent-text" />}
                </li>
              )
            })}
          </ul>
          {footer && <p className="border-t border-border-subtle px-4 py-3 text-badge text-text-muted">{footer}</p>}
        </Popover>
      )}
    </>
  )
}
