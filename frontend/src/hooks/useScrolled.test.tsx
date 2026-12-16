// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useScrolled } from './useScrolled'

// Doble de IntersectionObserver: guarda el callback para dispararlo a mano en la prueba.
function stubObserver() {
  const callbacks: Array<(entries: Array<{ isIntersecting: boolean }>) => void> = []
  const disconnect = vi.fn()
  class FakeObserver {
    constructor(cb: (entries: Array<{ isIntersecting: boolean }>) => void) {
      callbacks.push(cb)
    }
    observe = vi.fn()
    disconnect = disconnect
  }
  vi.stubGlobal('IntersectionObserver', FakeObserver)
  return { callbacks, disconnect }
}

function Harness() {
  const { sentinel, scrolled } = useScrolled()
  return (
    <div>
      <div ref={sentinel} />
      <header data-scrolled={scrolled || undefined}>cabecera</header>
    </div>
  )
}

afterEach(() => vi.unstubAllGlobals())

describe('useScrolled', () => {
  it('arriba del todo la cabecera no lleva data-scrolled; al salir el centinela, sí', () => {
    const { callbacks } = stubObserver()
    render(<Harness />)
    const header = screen.getByText('cabecera')
    expect(header.hasAttribute('data-scrolled')).toBe(false)

    callbacks[0]([{ isIntersecting: false }]) // el centinela salió de la pantalla
    expect(header.hasAttribute('data-scrolled')).toBe(true)

    callbacks[0]([{ isIntersecting: true }]) // se volvió arriba
    expect(header.hasAttribute('data-scrolled')).toBe(false)
  })

  it('sin IntersectionObserver no falla y la cabecera queda transparente', () => {
    vi.stubGlobal('IntersectionObserver', undefined)
    render(<Harness />)
    expect(screen.getByText('cabecera').hasAttribute('data-scrolled')).toBe(false)
  })

  it('al desmontar deja de observar', () => {
    const { disconnect } = stubObserver()
    const { unmount } = render(<Harness />)
    unmount()
    expect(disconnect).toHaveBeenCalled()
  })
})
