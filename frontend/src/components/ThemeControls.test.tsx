// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ThemeControls } from './ThemeControls'

afterEach(cleanup)

function renderControls(preference: 'system' | 'light' | 'dark' = 'system', accent: 'red' | 'blue' = 'red') {
  const handlers = { onChangePreference: vi.fn(), onChangeAccent: vi.fn() }
  render(<ThemeControls preference={preference} accent={accent} {...handlers} />)
  return handlers
}

describe('ThemeControls', () => {
  it('marca como activa la apariencia elegida (Sistema por defecto)', () => {
    renderControls()
    expect(screen.getByRole('button', { name: 'Sistema' }).getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByRole('button', { name: 'Oscuro' }).getAttribute('aria-pressed')).toBe('false')
  })

  it('el botón Oscuro avisa con «dark»', async () => {
    const { onChangePreference } = renderControls()
    await userEvent.click(screen.getByRole('button', { name: 'Oscuro' }))
    expect(onChangePreference).toHaveBeenCalledWith('dark')
  })

  it('se puede volver a Sistema desde una elección explícita', async () => {
    const { onChangePreference } = renderControls('dark')
    await userEvent.click(screen.getByRole('button', { name: 'Sistema' }))
    expect(onChangePreference).toHaveBeenCalledWith('system')
  })

  it('cambia el acento a azul y marca el activo', async () => {
    const { onChangeAccent } = renderControls('system', 'red')
    expect(screen.getByRole('button', { name: 'Rojo' }).getAttribute('aria-pressed')).toBe('true')
    await userEvent.click(screen.getByRole('button', { name: 'Azul' }))
    expect(onChangeAccent).toHaveBeenCalledWith('blue')
  })
})
