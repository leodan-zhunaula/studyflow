import { useId, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { matches } from '../utils/text'
import { Icon } from './Icon'
import { Popover } from './Popover'
import { fieldErrorTextClass, inputClass } from './ui'

// =============================================================================
// Combobox — campo con búsqueda para listas largas (pantallas 12, 27 y 67)
// =============================================================================
// Diferencia con `Combo`: aquí se ESCRIBE para filtrar y se puede crear una opción nueva.
// Úsalo cuando la lista crece (materias); para listas cortas y cerradas usa `Combo`.
//
// Sigue el patrón ARIA «combobox»: un <input role="combobox"> con `aria-expanded` y
// `aria-activedescendant` (qué opción está resaltada) y una lista <ul role="listbox"> con
// opciones <li role="option">. Eso es lo que permite manejarlo entero con el teclado y que
// un lector de pantalla diga cuántas opciones hay y cuál está elegida.
//
// Teclado: ↓/↑ mueven, Enter elige, Esc cierra y deja el valor anterior, Tab sale.
// -----------------------------------------------------------------------------

export interface ComboboxOption {
  id: string
  name: string
  // Clase del punto de color (materias). Opcional.
  dotClass?: string
}

interface ComboboxProps {
  id: string
  value: string | null
  options: ComboboxOption[]
  onChange: (id: string | null) => void
  // Si se pasa, la última fila ofrece crear la opción escrita. Devuelve la creada o null si falló.
  onCreate?: (name: string) => Promise<ComboboxOption | null>
  // Texto de la opción «vacía» (p. ej. «Sin materia»). Sin él, el campo no admite vacío.
  emptyLabel?: string
  placeholder?: string
  createLabel?: (query: string) => string
  disabled?: boolean
}

// Una fila de la lista desplegable, ya sea una opción, el vacío o «Crear…».
type Row =
  | { kind: 'empty'; key: string }
  | { kind: 'option'; key: string; option: ComboboxOption }
  | { kind: 'create'; key: string }

export function Combobox({
  id,
  value,
  options,
  onChange,
  onCreate,
  emptyLabel,
  placeholder = 'Buscar o crear…',
  createLabel = (query) => `Crear «${query}»`,
  disabled = false,
}: ComboboxProps) {
  const listId = useId()
  const input = useRef<HTMLInputElement>(null)
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const [creating, setCreating] = useState(false)
  const [error, setError] = useState('')

  const selected = options.find((o) => o.id === value) ?? null
  const trimmed = query.trim()
  const filtered = useMemo(() => options.filter((o) => matches(o.name, query)), [options, query])
  // Solo se ofrece crear si lo escrito no coincide EXACTAMENTE con una materia que ya existe.
  const canCreate = Boolean(onCreate) && trimmed !== '' && !options.some((o) => matches(o.name, trimmed) && o.name.length === trimmed.length)

  const rows: Row[] = [
    ...(emptyLabel !== undefined && trimmed === '' ? [{ kind: 'empty' as const, key: '__empty' }] : []),
    ...filtered.map((option) => ({ kind: 'option' as const, key: option.id, option })),
    ...(canCreate ? [{ kind: 'create' as const, key: '__create' }] : []),
  ]
  const activeRow = rows[Math.min(active, rows.length - 1)]

  function close(restoreFocus = true) {
    setOpen(false)
    setQuery('')
    setActive(0)
    setError('')
    if (restoreFocus) input.current?.focus()
  }

  function choose(row: Row | undefined) {
    if (!row) return
    if (row.kind === 'empty') {
      onChange(null)
      close()
    } else if (row.kind === 'option') {
      onChange(row.option.id)
      close()
    } else {
      void create()
    }
  }

  async function create() {
    if (!onCreate || !canCreate || creating) return
    setCreating(true)
    const made = await onCreate(trimmed)
    setCreating(false)
    if (made) {
      onChange(made.id)
      close()
    } else {
      setError('No se pudo crear. Inténtalo de nuevo.')
    }
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      if (!open) return setOpen(true)
      const delta = event.key === 'ArrowDown' ? 1 : -1
      setActive((i) => (rows.length === 0 ? 0 : (i + delta + rows.length) % rows.length))
    } else if (event.key === 'Enter') {
      if (!open) return
      event.preventDefault()
      choose(activeRow)
    } else if (event.key === 'Escape') {
      if (!open) return
      event.preventDefault()
      event.stopPropagation() // no cierra también la ventana de la tarea
      close()
    } else if (event.key === 'Tab' && open) {
      close(false)
    }
  }

  return (
    <div className="relative">
      <div className="relative">
        {open && <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-text-muted" />}
        <input
          ref={input}
          id={id}
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={open && activeRow ? `${listId}-${activeRow.key}` : undefined}
          autoComplete="off"
          disabled={disabled}
          // Cerrado enseña lo elegido; abierto, lo que se está escribiendo.
          value={open ? query : (selected?.name ?? '')}
          placeholder={open ? placeholder : (emptyLabel ?? placeholder)}
          onChange={(e) => {
            setQuery(e.target.value)
            setActive(0)
            if (!open) setOpen(true)
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          className={`${inputClass} ${open ? 'pl-8' : ''} pr-14`}
        />
        <span className="absolute right-2 top-1/2 flex -translate-y-1/2 items-center gap-0.5">
          {selected && !open && emptyLabel !== undefined && (
            <button
              type="button"
              onClick={() => onChange(null)}
              aria-label={`Quitar ${selected.name}`}
              className="inline-flex size-6 items-center justify-center rounded-full text-text-secondary hover:bg-bg-surface-hover hover:text-text-primary"
            >
              <Icon name="close" className="size-3.5" />
            </button>
          )}
          <span className="pointer-events-none flex size-6 items-center justify-center text-text-secondary">
            <Icon name={open ? 'chevronUp' : 'chevronDown'} className="size-4" />
          </span>
        </span>
      </div>
      {error && <p className={fieldErrorTextClass}>{error}</p>}

      {open && (
        <Popover anchor={input} onClose={() => close(false)} width="anchor" minWidth={280} align="start" label="Opciones">
          <ul id={listId} role="listbox" className="max-h-60 overflow-y-auto p-1.5">
            {rows.map((row, index) => {
              const isActive = index === Math.min(active, rows.length - 1)
              const isSelected = row.kind === 'option' ? row.option.id === value : row.kind === 'empty' && value === null
              return (
                <li
                  key={row.key}
                  id={`${listId}-${row.key}`}
                  role="option"
                  aria-selected={isSelected}
                  // `onMouseDown` y no `onClick`: el clic no debe quitar el foco del campo antes de tiempo.
                  onMouseDown={(e) => {
                    e.preventDefault()
                    choose(row)
                  }}
                  onMouseEnter={() => setActive(index)}
                  className={`flex min-h-11 cursor-pointer items-center gap-2.5 rounded-md px-3 py-2 text-body md:min-h-0 ${
                    isActive ? 'bg-accent-soft text-accent-text' : 'text-text-primary'
                  }`}
                >
                  {row.kind === 'empty' && (
                    <>
                      <span className="size-2.5 rounded-full border border-dashed border-text-muted" />
                      {emptyLabel}
                    </>
                  )}
                  {row.kind === 'option' && (
                    <>
                      {row.option.dotClass && <span className={`size-2.5 shrink-0 rounded-full ${row.option.dotClass}`} />}
                      <span className="truncate">{row.option.name}</span>
                    </>
                  )}
                  {row.kind === 'create' && (
                    <>
                      <Icon name="plus" className="size-4" />
                      {creating ? 'Creando…' : createLabel(trimmed)}
                      <span className="ml-auto text-body-small text-text-secondary">Enter</span>
                    </>
                  )}
                  {isSelected && row.kind !== 'create' && <Icon name="check" className="ml-auto size-4 text-accent-text" />}
                </li>
              )
            })}
            {rows.length === 0 && <li className="px-3 py-2 text-body-small text-text-muted">Ninguna opción coincide con «{trimmed}»</li>}
          </ul>
        </Popover>
      )}
    </div>
  )
}
