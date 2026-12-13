// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Accent, ThemePreference } from '../../theme/theme'
import { ThemeSettings } from './ThemeSettings'

afterEach(cleanup)

function setup(preference: ThemePreference = 'system', accent: Accent = 'red') {
  const onChangePreference = vi.fn()
  const onChangeAccent = vi.fn()
  render(<ThemeSettings preference={preference} accent={accent} resolved="light" onChangePreference={onChangePreference} onChangeAccent={onChangeAccent} />)
  return { onChangePreference, onChangeAccent }
}

describe('ThemeSettings (pantalla 15)', () => {
  it('«Sistema» es la apariencia por defecto', () => {
    setup()
    expect(screen.getByRole('button', { name: 'Sistema' }).getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByRole('button', { name: 'Claro' }).getAttribute('aria-pressed')).toBe('false')
  })

  it.each([
    ['Claro', 'light'],
    ['Oscuro', 'dark'],
    ['Sistema', 'system'],
  ])('«%s» guarda %s', async (name, value) => {
    const { onChangePreference } = setup(value === 'system' ? 'dark' : 'system')
    await userEvent.click(screen.getByRole('button', { name }))
    expect(onChangePreference).toHaveBeenCalledWith(value)
  })

  it('cambia el acento a azul y marca el activo', async () => {
    const { onChangeAccent } = setup('system', 'red')
    expect(screen.getByRole('button', { name: /rojo/i }).getAttribute('aria-pressed')).toBe('true')
    await userEvent.click(screen.getByRole('button', { name: /azul studyflow/i }))
    expect(onChangeAccent).toHaveBeenCalledWith('blue')
  })

  it('muestra las 4 vistas previas: rojo/azul × claro/oscuro, cada una con sus atributos de tema', () => {
    setup()
    const previews = screen.getAllByRole('img', { name: /vista previa/i })
    expect(previews).toHaveLength(4)
    expect(previews.map((p) => `${p.getAttribute('data-theme')}-${p.getAttribute('data-accent')}`).sort()).toEqual(['dark-blue', 'dark-red', 'light-blue', 'light-red'])
  })

  it('dice que los colores de prioridad y materia no cambian', () => {
    setup()
    expect(screen.getByText(/los colores de prioridad y de materia no cambian/i)).toBeTruthy()
  })
})
