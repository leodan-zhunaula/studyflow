import { useEffect, useRef, useState } from 'react'
import type { ApiResult } from '../../api/client'
import type { MoodleConnection } from '../../settings/types'
import { errorBoxClass, fieldErrorClass, fieldErrorTextClass, fieldHelpClass, fieldLabelClass, ghostButtonClass, inputClass, primaryButtonClass, secondaryButtonClass } from '../ui'
import { ConfirmDialog } from './ConfirmDialog'

// =============================================================================
// MoodleUrlField — campo de URL del calendario de Moodle, de SOLO ESCRITURA
// =============================================================================
// La URL de Moodle incluye un token personal: quien la tenga puede leer tu
// calendario. Por eso (contrato § 2.5 y § 6.6):
//   - El backend NUNCA la devuelve: solo el dominio. Aquí nunca se muestra, solo
//     «Guardada para <dominio> · por seguridad no se vuelve a mostrar».
//   - Lo que se escribe vive solo en este campo hasta guardarlo; después se borra
//     de la memoria del componente. No va a localStorage, ni a la URL de la página,
//     ni a ningún texto que lea un lector de pantalla (aria-live).
//   - El campo está enmascarado (como una contraseña) con un botón «Mostrar».
//
// Tres estados (Secret field de Figma): sin conectar (campo vacío), conectada
// (bloqueado, con Probar / Cambiar URL / Desconectar) y cambiando la URL.
// -----------------------------------------------------------------------------

interface MoodleUrlFieldProps {
  connection: MoodleConnection
  onSave: (url: string) => Promise<ApiResult<MoodleConnection>>
  onTest: (url?: string) => Promise<ApiResult<{ ok: true; events: number }>>
  onDisconnect: () => Promise<ApiResult<void>>
  onOpenHelp: () => void
}

type TestState = { kind: 'idle' } | { kind: 'testing' } | { kind: 'ok'; events: number } | { kind: 'error'; message: string }

function Icon({ path }: { path: string }) {
  return (
    <svg className="size-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d={path} />
    </svg>
  )
}

const ICON_LOCK = 'M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z'
const ICON_REFRESH = 'M4 4v5h5M20 20v-5h-5M5.6 9A8 8 0 0118.4 7.6L20 9M18.4 15A8 8 0 015.6 16.4L4 15'
const ICON_PENCIL = 'M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z'
const ICON_X = 'M6 18L18 6M6 6l12 12'
const ICON_HELP = 'M8.228 9c.549-1.165 2.03-2 3.772-2 2.21 0 4 1.343 4 3 0 1.4-1.278 2.575-3.006 2.907-.542.104-.994.54-.994 1.093m0 3h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z'

export function MoodleUrlField({ connection, onSave, onTest, onDisconnect, onOpenHelp }: MoodleUrlFieldProps) {
  const [editing, setEditing] = useState(false)
  const [url, setUrl] = useState('')
  const [reveal, setReveal] = useState(false)
  const [saving, setSaving] = useState(false)
  const [fieldError, setFieldError] = useState('')
  const [test, setTest] = useState<TestState>({ kind: 'idle' })
  const [confirmDisconnect, setConfirmDisconnect] = useState(false)
  // Anuncio para lectores de pantalla. Una región «en vivo» debe EXISTIR antes de que
  // cambie su texto para que se lea, por eso está siempre en el DOM (oculta a la vista).
  // Nunca lleva la URL, solo el resultado.
  const [announcement, setAnnouncement] = useState('')

  // Gestión del FOCO (teclado y lectores de pantalla): al pulsar «Cambiar URL» el
  // botón desaparece, y sin esto el foco se perdería en el documento. Entonces:
  //   - al empezar a cambiar la URL, el foco va al campo;
  //   - al cancelar o guardar, vuelve a «Cambiar URL»;
  //   - al desconectar, el campo vacío recibe el foco (lo siguiente es conectar);
  //   - al conectar por primera vez, el foco va a «Probar conexión» (el campo desaparece).
  const inputRef = useRef<HTMLInputElement>(null)
  const changeRef = useRef<HTMLButtonElement>(null)
  const testRef = useRef<HTMLButtonElement>(null)
  const wasEditing = useRef(false)
  const wasConfigured = useRef(connection.configured)
  useEffect(() => {
    if (editing) inputRef.current?.focus()
    else if (wasEditing.current) changeRef.current?.focus()
    wasEditing.current = editing
  }, [editing])
  useEffect(() => {
    if (wasConfigured.current && !connection.configured) inputRef.current?.focus()
    if (!wasConfigured.current && connection.configured) testRef.current?.focus()
    wasConfigured.current = connection.configured
  }, [connection.configured])

  // El campo se muestra si no hay URL guardada o si la persona pidió cambiarla.
  const showInput = !connection.configured || editing

  function closeInput() {
    setUrl('') // la URL se olvida en cuanto deja de hacer falta
    setReveal(false)
    setFieldError('')
    setEditing(false)
  }

  async function save() {
    const value = url.trim()
    if (value === '') return setFieldError('Pega la URL del calendario de Moodle.')
    if (!value.toLowerCase().startsWith('https://')) return setFieldError('La URL debe empezar por https:// (copia el enlace completo de Moodle).')

    setSaving(true)
    setFieldError('')
    const result = await onSave(value)
    setSaving(false)
    if (result.ok) {
      closeInput()
      setTest({ kind: 'idle' })
      setAnnouncement(`URL guardada. Moodle conectado a ${result.value.domain}.`)
    } else {
      setFieldError(result.error.message) // la URL anterior se conserva
    }
  }

  async function runTest() {
    setTest({ kind: 'testing' })
    const result = await onTest()
    setTest(result.ok ? { kind: 'ok', events: result.value.events } : { kind: 'error', message: result.error.message })
  }

  async function disconnect(): Promise<string> {
    const result = await onDisconnect()
    if (!result.ok) return result.error.message
    setConfirmDisconnect(false)
    setTest({ kind: 'idle' })
    setAnnouncement('Moodle desconectado. La URL se borró.')
    return ''
  }

  return (
    <div>
      <p role="status" className="sr-only">
        {announcement}
      </p>
      <label htmlFor="moodle-url" className={fieldLabelClass}>
        URL del calendario de Moodle (.ics)
      </label>

      {showInput ? (
        <>
          <div className="relative">
            <input
              ref={inputRef}
              id="moodle-url"
              // Enmascarado como una contraseña: el token no queda a la vista de quien mire la pantalla.
              type={reveal ? 'text' : 'password'}
              value={url}
              onChange={(event) => setUrl(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault()
                  void save()
                }
                // Esc cancela el cambio de URL (como en los diálogos).
                if (event.key === 'Escape' && editing) closeInput()
              }}
              placeholder="https://tu-aula-virtual/calendar/export_execute.php?..."
              autoComplete="off"
              spellCheck={false}
              aria-invalid={fieldError !== ''}
              aria-describedby="moodle-url-help"
              className={`${inputClass} pr-20 ${fieldError ? fieldErrorClass : ''}`}
            />
            <button
              type="button"
              onClick={() => setReveal((value) => !value)}
              aria-pressed={reveal}
              className="absolute right-1 top-1/2 inline-flex min-h-11 -translate-y-1/2 items-center rounded-full px-3 text-label-small text-text-secondary hover:text-text-primary md:min-h-0 md:py-1"
            >
              {reveal ? 'Ocultar' : 'Mostrar'}
            </button>
          </div>
          {fieldError ? (
            <p id="moodle-url-help" role="alert" className={fieldErrorTextClass}>
              {fieldError}
            </p>
          ) : (
            <p id="moodle-url-help" className={fieldHelpClass}>
              Es personal: incluye tu clave de Moodle. StudyFlow la guarda cifrada y no la vuelve a mostrar.
            </p>
          )}
          <div className="mt-3 flex flex-wrap items-center gap-2.5">
            <button type="button" onClick={save} disabled={saving} className={primaryButtonClass}>
              {saving ? 'Probando...' : connection.configured ? 'Guardar nueva URL' : 'Guardar y probar'}
            </button>
            {editing && (
              <button type="button" onClick={closeInput} className={secondaryButtonClass}>
                Cancelar
              </button>
            )}
            <button type="button" onClick={onOpenHelp} className={ghostButtonClass}>
              <Icon path={ICON_HELP} />
              ¿Dónde encuentro esta URL?
            </button>
          </div>
        </>
      ) : (
        <>
          {/* Bloqueado: nunca muestra la URL, solo el dominio. */}
          <div id="moodle-url" role="note" className="flex items-center gap-2 rounded-sm border border-border-field bg-bg-input px-3 py-2.5 text-body text-text-primary">
            <span className="text-text-secondary">
              <Icon path={ICON_LOCK} />
            </span>
            <span className="min-w-0 break-words">Guardada para {connection.domain} · por seguridad no se vuelve a mostrar</span>
          </div>

          {connection.lastError ? (
            <p className="mt-1.5 text-badge text-status-danger-text">No se pudo sincronizar: {connection.lastError.message}</p>
          ) : (
            <p className="mt-1.5 text-badge text-status-success-text">
              Conectado{connection.lastSyncEvents !== null ? ` · ${connection.lastSyncEvents} eventos encontrados` : ''}
            </p>
          )}

          <div className="mt-3 flex flex-wrap items-center gap-2.5">
            <button ref={testRef} type="button" onClick={runTest} disabled={test.kind === 'testing'} className={secondaryButtonClass}>
              <Icon path={ICON_REFRESH} />
              {test.kind === 'testing' ? 'Probando...' : 'Probar conexión'}
            </button>
            <button ref={changeRef} type="button" onClick={() => setEditing(true)} className={secondaryButtonClass}>
              <Icon path={ICON_PENCIL} />
              Cambiar URL
            </button>
            <button type="button" onClick={() => setConfirmDisconnect(true)} className={ghostButtonClass}>
              <Icon path={ICON_X} />
              Desconectar
            </button>
            <button type="button" onClick={onOpenHelp} className={ghostButtonClass}>
              <Icon path={ICON_HELP} />
              ¿Dónde encuentro esta URL?
            </button>
          </div>

          {/* Resultado de «Probar conexión»: lo anuncia el lector de pantalla (role=status). */}
          {test.kind === 'ok' && (
            <p role="status" className="mt-3 text-body-small text-status-success-text">
              Conexión correcta · {test.events} eventos encontrados.
            </p>
          )}
          {test.kind === 'error' && (
            <p role="alert" className={`mt-3 ${errorBoxClass}`}>
              {test.message}
            </p>
          )}
        </>
      )}

      {confirmDisconnect && (
        <ConfirmDialog
          title="¿Desconectar Moodle?"
          message="Se borra la URL guardada. Las tareas que ya importaste se quedan, pero dejarán de actualizarse hasta que conectes otro calendario."
          confirmLabel="Desconectar"
          onCancel={() => setConfirmDisconnect(false)}
          onConfirm={disconnect}
        />
      )}
    </div>
  )
}
