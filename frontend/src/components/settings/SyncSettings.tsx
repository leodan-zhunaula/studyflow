import { useState } from 'react'
import type { ApiResult } from '../../api/client'
import type { MoodleConnection, Settings } from '../../settings/types'
import { MIN_AUTO_DELETE_DAYS, validateSettings } from '../../utils/settingsRules'
import { Badge } from '../Badge'
import { compactFieldClass, fieldClass, fieldErrorTextClass, secondaryButtonClass } from '../ui'
import { InfoTooltip } from './InfoTooltip'
import { MoodleHelpDrawer } from './MoodleHelpDrawer'
import { MoodleUrlField } from './MoodleUrlField'
import { SettingRow, SettingsCard, SettingsGroup } from './SettingRow'
import { Toggle } from './Toggle'

// =============================================================================
// SyncSettings — Configuración › Sincronización (pantallas 14, 19 y 21 de Figma)
// =============================================================================

interface SyncSettingsProps {
  settings: Settings
  update: (patch: Partial<Settings>) => Promise<ApiResult<Settings>>
  connection: MoodleConnection | null
  connectionError: string
  onSaveUrl: (url: string) => Promise<ApiResult<MoodleConnection>>
  onTest: (url?: string) => Promise<ApiResult<{ ok: true; events: number }>>
  onDisconnect: () => Promise<ApiResult<void>>
}

const DEFAULT_AUTO_DELETE_DAYS = 7

export function SyncSettings({ settings, update, connection, connectionError, onSaveUrl, onTest, onDisconnect }: SyncSettingsProps) {
  const [helpOpen, setHelpOpen] = useState(false)
  // Texto que se está escribiendo en «días»; se valida antes de guardar.
  const [daysDraft, setDaysDraft] = useState(String(settings.autoDeleteDays ?? DEFAULT_AUTO_DELETE_DAYS))
  const [daysError, setDaysError] = useState('')

  function changeMissingMode(mode: Settings['missingTaskMode']) {
    setDaysError('')
    if (mode === 'keep') return void update({ missingTaskMode: 'keep', autoDeleteDays: null })
    const days = Number(daysDraft) >= MIN_AUTO_DELETE_DAYS ? Number(daysDraft) : DEFAULT_AUTO_DELETE_DAYS
    setDaysDraft(String(days))
    void update({ missingTaskMode: 'autoDelete', autoDeleteDays: days })
  }

  // Se guarda al salir del campo (o con Intro) si el valor cumple el mínimo de 3 días.
  function commitDays() {
    const days = Number(daysDraft)
    const patch: Partial<Settings> = { missingTaskMode: 'autoDelete', autoDeleteDays: Number.isFinite(days) && daysDraft.trim() !== '' ? days : null }
    const message = validateSettings(patch, settings)
    if (message) return setDaysError(message)
    setDaysError('')
    if (days !== settings.autoDeleteDays) void update(patch)
  }

  return (
    <>
      <SettingsCard id="sync" title="Sincronización" description="Conecta StudyFlow con tus fuentes de entregas. Hoy: Moodle. Próximamente: otras plataformas.">
        <SettingsGroup>Moodle</SettingsGroup>

        {connection ? (
          <MoodleUrlField connection={connection} onSave={onSaveUrl} onTest={onTest} onDisconnect={onDisconnect} onOpenHelp={() => setHelpOpen(true)} />
        ) : (
          <p role={connectionError ? 'alert' : 'status'} className="text-body-small text-text-secondary">
            {connectionError || 'Cargando el estado de la conexión...'}
          </p>
        )}

        <div className="mt-5">
          <SettingRow id="sync-open" title="Sincronizar al abrir la app" description="Descarga el calendario de Moodle cada vez que entras. Si lo apagas, solo con «Sincronizar ahora».">
            <Toggle checked={settings.syncOnOpen} onChange={(checked) => void update({ syncOnOpen: checked })} labelledBy="sync-open-label" describedBy="sync-open-desc" />
          </SettingRow>

          <SettingRow
            id="sync-missing"
            title="Cuando una tarea ya no está en Moodle"
            description={`Pasa a Moodle › Revisión. Puedes mantenerla hasta revisarla o borrarla sola tras unos días (mínimo ${MIN_AUTO_DELETE_DAYS}).`}
          >
            <div className="flex flex-col items-start gap-2 sm:items-end">
              <select
                aria-labelledby="sync-missing-label"
                value={settings.missingTaskMode}
                onChange={(event) => changeMissingMode(event.target.value as Settings['missingTaskMode'])}
                className={compactFieldClass}
              >
                <option value="keep">Mantener hasta que yo revise</option>
                <option value="autoDelete">Borrar sola tras unos días</option>
              </select>
              {settings.missingTaskMode === 'autoDelete' && (
                <div className="flex items-center gap-2">
                  <label htmlFor="auto-delete-days" className="text-body-small text-text-secondary">
                    Borrar tras
                  </label>
                  <input
                    id="auto-delete-days"
                    type="number"
                    inputMode="numeric"
                    min={MIN_AUTO_DELETE_DAYS}
                    value={daysDraft}
                    onChange={(event) => setDaysDraft(event.target.value)}
                    onBlur={commitDays}
                    onKeyDown={(event) => event.key === 'Enter' && commitDays()}
                    aria-invalid={daysError !== ''}
                    aria-describedby={daysError ? 'auto-delete-days-error' : undefined}
                    className={fieldClass('w-20')}
                  />
                  <span className="text-body-small text-text-secondary">días</span>
                </div>
              )}
              {daysError && (
                <p id="auto-delete-days-error" role="alert" className={`${fieldErrorTextClass} max-w-xs`}>
                  {daysError}
                </p>
              )}
            </div>
          </SettingRow>

          <SettingRow
            id="sync-owner"
            title={
              <>
                Moodle manda en título, descripción, fecha y materia{' '}
                <InfoTooltip label="Qué campos sobrescribe Moodle" title="Moodle manda en estos campos">
                  Se reemplazan con cada sincronización: título, descripción, fecha de entrega y materia. Son tuyos y no se tocan: prioridad y completada.
                </InfoTooltip>
              </>
            }
            description="La prioridad y «completada» siempre son tuyas."
          />
        </div>

        <SettingsGroup>Próximas integraciones</SettingsGroup>
        <div className="flex flex-wrap items-center gap-3 rounded-md border border-border-subtle p-4 opacity-70" aria-disabled="true">
          <span className="flex size-10 items-center justify-center rounded-md bg-accent-soft text-accent-text" aria-hidden="true">
            <svg className="size-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
            </svg>
          </span>
          <div className="min-w-0 flex-1">
            <p className="flex flex-wrap items-center gap-2 text-label text-text-secondary">
              Google Calendar <Badge tone="warning">Próximamente</Badge>
            </p>
            <p className="text-body-small text-text-secondary">Exportar tus tareas con fecha a Google Calendar.</p>
          </div>
          <button type="button" disabled className={secondaryButtonClass}>
            Próximamente
          </button>
        </div>
      </SettingsCard>

      {helpOpen && <MoodleHelpDrawer onClose={() => setHelpOpen(false)} />}
    </>
  )
}
