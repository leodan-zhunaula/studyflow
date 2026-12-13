// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Toggle } from './Toggle'

afterEach(cleanup)

function setup(checked: boolean) {
  const onChange = vi.fn()
  render(
    <>
      <p id="label">Sincronizar al abrir</p>
      <Toggle checked={checked} onChange={onChange} labelledBy="label" />
    </>,
  )
  return onChange
}

describe('Toggle', () => {
  it('es un interruptor con nombre y estado accesibles', () => {
    setup(true)
    const toggle = screen.getByRole('switch', { name: 'Sincronizar al abrir' })
    expect(toggle.getAttribute('aria-checked')).toBe('true')
  })

  it('al pulsarlo avisa con el valor contrario', async () => {
    expect(await (async () => { const f = setup(true); await userEvent.click(screen.getByRole('switch')); return f })()).toHaveBeenCalledWith(false)
  })

  it('se activa con el teclado (Espacio e Intro)', async () => {
    const onChange = setup(false)
    await userEvent.tab()
    await userEvent.keyboard(' ')
    await userEvent.keyboard('{Enter}')
    expect(onChange).toHaveBeenCalledTimes(2)
    expect(onChange).toHaveBeenCalledWith(true)
  })

  it('desactivado no responde', async () => {
    const onChange = vi.fn()
    render(<Toggle checked={false} onChange={onChange} labelledBy="x" disabled />)
    await userEvent.click(screen.getByRole('switch'))
    expect(onChange).not.toHaveBeenCalled()
  })
})
