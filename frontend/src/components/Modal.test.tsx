// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Modal } from './Modal'

afterEach(cleanup)

describe('Modal — foco y teclado', () => {
  it('al abrir, el foco entra en el diálogo en el primer control que no es la X', () => {
    render(
      <Modal title="¿Desconectar?" onClose={vi.fn()}>
        <button>Cancelar</button>
        <button>Desconectar</button>
      </Modal>,
    )
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Cancelar' }))
  })

  it('respeta un campo que ya pidió el foco (autoFocus)', () => {
    render(
      <Modal title="Nueva tarea" onClose={vi.fn()}>
        <button>Antes</button>
        <input aria-label="Título" autoFocus />
      </Modal>,
    )
    expect(document.activeElement).toBe(screen.getByLabelText('Título'))
  })

  it('Tab se queda dentro del diálogo (de la última a la primera) y Mayús+Tab al revés', async () => {
    render(
      <Modal title="Prueba" onClose={vi.fn()}>
        <button>Uno</button>
        <button>Dos</button>
      </Modal>,
    )
    const close = screen.getByRole('button', { name: /cerrar/i })
    const one = screen.getByRole('button', { name: 'Uno' })
    const two = screen.getByRole('button', { name: 'Dos' })
    // El orden del DOM es: X, Uno, Dos.
    two.focus()
    await userEvent.tab()
    expect(document.activeElement).toBe(close)
    await userEvent.tab({ shift: true })
    expect(document.activeElement).toBe(two)
    expect(one).toBeTruthy()
  })

  it('al cerrar, el foco vuelve a quien lo abrió', () => {
    const opener = document.createElement('button')
    document.body.appendChild(opener)
    opener.focus()
    const { unmount } = render(
      <Modal title="Prueba" onClose={vi.fn()}>
        <button>Dentro</button>
      </Modal>,
    )
    expect(document.activeElement).not.toBe(opener)
    unmount()
    expect(document.activeElement).toBe(opener)
    opener.remove()
  })

  it('al cerrar NO le quita el foco a un campo que lo pidió mientras tanto', () => {
    const opener = document.createElement('button')
    const other = document.createElement('input')
    document.body.append(opener, other)
    opener.focus()
    const { unmount } = render(
      <Modal title="Prueba" onClose={vi.fn()}>
        <button>Dentro</button>
      </Modal>,
    )
    other.focus() // algo fuera del diálogo toma el foco (p. ej. el campo de la URL tras desconectar)
    unmount()
    expect(document.activeElement).toBe(other)
    opener.remove()
    other.remove()
  })

  it('Esc cierra', async () => {
    const onClose = vi.fn()
    render(
      <Modal title="Prueba" onClose={onClose}>
        <button>Dentro</button>
      </Modal>,
    )
    await userEvent.keyboard('{Escape}')
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})
