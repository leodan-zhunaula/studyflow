// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ErrorBoundary } from './ErrorBoundary'

afterEach(cleanup)

function Bomb({ explode }: { explode: boolean }) {
  if (explode) throw new Error('fallo de prueba')
  return <p>Todo bien</p>
}

describe('ErrorBoundary', () => {
  it('sin fallos muestra la app tal cual', () => {
    render(
      <ErrorBoundary>
        <Bomb explode={false} />
      </ErrorBoundary>,
    )
    expect(screen.getByText('Todo bien')).toBeTruthy()
  })

  it('si algo falla al dibujar, en vez de una página en blanco muestra el error con «Reintentar»', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    function Harness() {
      const [explode, setExplode] = useState(true)
      return (
        <ErrorBoundary>
          <Bomb explode={explode} />
          <button type="button" onClick={() => setExplode(false)}>arreglar</button>
        </ErrorBoundary>
      )
    }
    render(<Harness />)
    expect(screen.getByRole('alert').textContent).toContain('Algo salió mal')
    expect(screen.getByText(/fallo de prueba/)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Recargar la página' })).toBeTruthy()
    vi.mocked(console.error).mockRestore()
  })
})
