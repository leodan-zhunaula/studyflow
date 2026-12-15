// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_SETTINGS } from '../../settings/types'
import { ok } from '../../utils/result'
import { SettingsPage } from './SettingsPage'

afterEach(cleanup)

function setup(overrides: Partial<Parameters<typeof SettingsPage>[0]> = {}) {
  render(
    <SettingsPage
      settings={DEFAULT_SETTINGS}
      settingsLoading={false}
      settingsError=""
      update={vi.fn(async () => ok(DEFAULT_SETTINGS))}
      connection={null}
      connectionError=""
      onSaveUrl={vi.fn()}
      onTest={vi.fn()}
      onDisconnect={vi.fn()}
      theme={{ preference: 'system', accent: 'red', resolved: 'light', special: 'none', choosePreference: vi.fn(), chooseAccent: vi.fn(), chooseSpecial: vi.fn() }}
      {...overrides}
    />,
  )
}

describe('SettingsPage', () => {
  it('abre en General y marca la sección actual', () => {
    setup()
    expect(screen.getByRole('heading', { name: 'General' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'General' }).getAttribute('aria-current')).toBe('page')
  })

  it.each([
    ['Tema', 'Tema'],
    ['Sincronización', 'Sincronización'],
    ['Notificaciones', 'Notificaciones'],
  ])('el submenú lleva a «%s»', async (button, heading) => {
    setup()
    await userEvent.click(screen.getByRole('button', { name: button }))
    expect(screen.getByRole('heading', { name: heading })).toBeTruthy()
  })

  it('si guardar falla, lo dice con role=alert', () => {
    setup({ settingsError: 'Sin conexión con el servidor.' })
    expect(screen.getByRole('alert').textContent).toContain('No se pudo guardar el cambio: Sin conexión con el servidor.')
  })

  it('no hay botón «Guardar»: se guarda automáticamente', () => {
    setup()
    expect(screen.queryByRole('button', { name: /^guardar$/i })).toBeNull()
  })
})
