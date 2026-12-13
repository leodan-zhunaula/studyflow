// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { MoodleHelpDrawer } from './MoodleHelpDrawer'

afterEach(cleanup)

describe('MoodleHelpDrawer (pantalla 21)', () => {
  it('muestra los 5 pasos', () => {
    render(<MoodleHelpDrawer onClose={vi.fn()} />)
    expect(screen.getByRole('dialog', { name: 'Conectar Moodle en 5 pasos' })).toBeTruthy()
    expect(within(screen.getByRole('list')).getAllByRole('listitem')).toHaveLength(5)
  })

  it('advierte que la URL es personal', () => {
    render(<MoodleHelpDrawer onClose={vi.fn()} />)
    expect(screen.getByRole('dialog').textContent).toMatch(/Es personal: no lo compartas/)
  })

  it('el foco entra en el panel (botón cerrar) y Esc lo cierra', async () => {
    const onClose = vi.fn()
    render(<MoodleHelpDrawer onClose={onClose} />)
    expect(document.activeElement).toBe(screen.getByRole('button', { name: /cerrar/i }))
    await userEvent.keyboard('{Escape}')
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('las preguntas frecuentes se abren y cierran (aria-expanded)', async () => {
    render(<MoodleHelpDrawer onClose={vi.fn()} />)
    const first = screen.getByRole('button', { name: /es seguro pegar/i })
    const second = screen.getByRole('button', { name: /cada cuánto se sincroniza/i })
    expect(first.getAttribute('aria-expanded')).toBe('true')
    expect(second.getAttribute('aria-expanded')).toBe('false')

    await userEvent.click(second)
    expect(second.getAttribute('aria-expanded')).toBe('true')
    expect(first.getAttribute('aria-expanded')).toBe('false')
    expect(screen.getByText(/no hay sincronización en segundo plano/i)).toBeTruthy()

    await userEvent.click(second)
    expect(second.getAttribute('aria-expanded')).toBe('false')
  })

  it('pulsar fuera del panel cierra', async () => {
    const onClose = vi.fn()
    const { container } = render(<MoodleHelpDrawer onClose={onClose} />)
    await userEvent.pointer({ keys: '[MouseLeft]', target: container.firstElementChild as Element })
    expect(onClose).toHaveBeenCalled()
  })
})
