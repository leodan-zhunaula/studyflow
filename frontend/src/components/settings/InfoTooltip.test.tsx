// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import { InfoTooltip } from './InfoTooltip'

afterEach(cleanup)

const setup = () =>
  render(
    <InfoTooltip label="Qué campos sobrescribe Moodle" title="Moodle manda en estos campos">
      Título, descripción, fecha y materia.
    </InfoTooltip>,
  )

const tooltip = () => screen.getByRole('tooltip', { hidden: true })

describe('InfoTooltip (pantalla 19)', () => {
  it('empieza cerrado pero su texto está enlazado al botón (lectores de pantalla)', () => {
    setup()
    const button = screen.getByRole('button', { name: 'Qué campos sobrescribe Moodle' })
    expect(tooltip().className).toContain('hidden')
    expect(button.getAttribute('aria-describedby')).toBe(tooltip().id)
    expect(tooltip().textContent).toContain('Título, descripción, fecha y materia.')
  })

  it('se abre con el teclado (foco) y se cierra con Esc', async () => {
    setup()
    await userEvent.tab()
    expect(tooltip().className).not.toContain('hidden')
    await userEvent.keyboard('{Escape}')
    expect(tooltip().className).toContain('hidden')
  })

  it('se abre al pasar el ratón y al pulsar (móvil)', async () => {
    setup()
    const button = screen.getByRole('button')
    await userEvent.hover(button)
    expect(tooltip().className).not.toContain('hidden')
    await userEvent.unhover(button)
    expect(tooltip().className).toContain('hidden')
    await userEvent.click(button)
    expect(button.getAttribute('aria-expanded')).toBe('true')
  })
})
