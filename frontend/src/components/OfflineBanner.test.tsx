// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { OfflineBanner } from './OfflineBanner'

afterEach(cleanup)

describe('OfflineBanner', () => {
  it('es un aviso accesible (role=alert) con la hora de los datos que se muestran', () => {
    render(<OfflineBanner lastOnlineAt={new Date('2026-12-14T18:40:00')} checking={false} onRetry={() => {}} />)
    const alert = screen.getByRole('alert')
    expect(alert.textContent).toContain('No hay conexión con el servidor')
    expect(alert.textContent).toContain('18:40')
    expect(alert.textContent).toContain('no se pueden crear ni editar')
  })

  it('si nunca hubo conexión no promete datos', () => {
    render(<OfflineBanner lastOnlineAt={null} checking={false} onRetry={() => {}} />)
    expect(screen.getByRole('alert').textContent).toContain('Aún no pudimos cargar tus tareas')
  })

  it('Reintentar llama a onRetry; mientras comprueba, el botón se desactiva', async () => {
    const onRetry = vi.fn()
    const { rerender } = render(<OfflineBanner lastOnlineAt={null} checking={false} onRetry={onRetry} />)
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(onRetry).toHaveBeenCalledTimes(1)
    rerender(<OfflineBanner lastOnlineAt={null} checking onRetry={onRetry} />)
    expect((screen.getByRole('button', { name: 'Comprobando…' }) as HTMLButtonElement).disabled).toBe(true)
  })
})
