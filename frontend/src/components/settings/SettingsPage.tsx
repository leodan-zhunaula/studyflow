import { useState } from 'react'
import type { ApiResult } from '../../api/client'
import type { MoodleConnection, Settings } from '../../settings/types'
import type { Accent, SpecialTheme, ResolvedTheme, ThemePreference } from '../../theme/theme'
import { errorBoxClass } from '../ui'
import { GeneralSettings } from './GeneralSettings'
import { NotificationSettings } from './NotificationSettings'
import { SyncSettings } from './SyncSettings'
import { ThemeSettings } from './ThemeSettings'

// =============================================================================
// SettingsPage — Configuración: submenú + la sección elegida (Figma 14, 15, 20, 28)
// =============================================================================
// Las pantallas dicen «Se guarda automáticamente»: no hay botón Guardar; cada
// control envía su cambio al momento. «Perfil» y «Materias» del submenú de Figma
// llegan en otros módulos (cuentas y materias), por eso no aparecen todavía.
// -----------------------------------------------------------------------------

export type SettingsSection = 'general' | 'theme' | 'sync' | 'notifications'

const SECTIONS: Array<{ id: SettingsSection; label: string }> = [
  { id: 'general', label: 'General' },
  { id: 'theme', label: 'Tema' },
  { id: 'sync', label: 'Sincronización' },
  { id: 'notifications', label: 'Notificaciones' },
]

interface SettingsPageProps {
  settings: Settings
  settingsLoading: boolean
  settingsError: string
  update: (patch: Partial<Settings>) => Promise<ApiResult<Settings>>
  connection: MoodleConnection | null
  connectionError: string
  onSaveUrl: (url: string) => Promise<ApiResult<MoodleConnection>>
  onTest: (url?: string) => Promise<ApiResult<{ ok: true; events: number }>>
  onDisconnect: () => Promise<ApiResult<void>>
  theme: {
    preference: ThemePreference
    accent: Accent
    resolved: ResolvedTheme
    special: SpecialTheme
    choosePreference: (p: ThemePreference) => void
    chooseAccent: (a: Accent) => void
    chooseSpecial: (s: SpecialTheme) => void
  }
  initialSection?: SettingsSection
}

export function SettingsPage({ settings, settingsLoading, settingsError, update, connection, connectionError, onSaveUrl, onTest, onDisconnect, theme, initialSection = 'general' }: SettingsPageProps) {
  const [section, setSection] = useState<SettingsSection>(initialSection)

  return (
    <div className="grid grid-cols-1 gap-6 md:grid-cols-4">
      <nav aria-label="Secciones de configuración" className="min-w-0 md:col-span-1">
        <ul className="flex flex-wrap gap-1 md:flex-col">
          {SECTIONS.map((item) => {
            const active = section === item.id
            return (
              <li key={item.id}>
                <button
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => setSection(item.id)}
                  className={`flex min-h-11 w-full items-center whitespace-nowrap rounded-full px-3 transition-colors md:min-h-9 ${
                    active ? 'bg-accent-soft text-accent-text text-label-strong' : 'text-text-secondary text-label hover:bg-bg-surface-hover hover:text-text-primary'
                  }`}
                >
                  {item.label}
                </button>
              </li>
            )
          })}
        </ul>
      </nav>

      <div className="min-w-0 space-y-4 md:col-span-3">
        {/* Un error al guardar un ajuste (el valor vuelve al anterior). */}
        {settingsError && (
          <p role="alert" className={errorBoxClass}>
            No se pudo guardar el cambio: {settingsError}
          </p>
        )}
        {settingsLoading && (
          <p role="status" className="text-body-small text-text-muted">
            Cargando tus ajustes...
          </p>
        )}

        {section === 'general' && <GeneralSettings settings={settings} update={update} />}
        {section === 'theme' && (
          <ThemeSettings
            preference={theme.preference}
            accent={theme.accent}
            resolved={theme.resolved}
            onChangePreference={theme.choosePreference}
            onChangeAccent={theme.chooseAccent}
            special={theme.special}
            onChangeSpecial={theme.chooseSpecial}
          />
        )}
        {section === 'sync' && (
          <SyncSettings settings={settings} update={update} connection={connection} connectionError={connectionError} onSaveUrl={onSaveUrl} onTest={onTest} onDisconnect={onDisconnect} />
        )}
        {section === 'notifications' && <NotificationSettings settings={settings} update={update} />}
      </div>
    </div>
  )
}
