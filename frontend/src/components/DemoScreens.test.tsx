// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { mockNotifications } from '../api/mocks/notifications.mock'
import { AssistantPage } from './assistant/AssistantPage'
import { DocumentsPage } from './documents/DocumentsPage'
import { NotificationCenter } from './NotificationCenter'
import { BoardSkeleton, ErrorState, TaskListSkeleton } from './Skeleton'

afterEach(cleanup)

describe('Skeleton y ErrorState', () => {
  it('los esqueletos avisan «Cargando» a los lectores de pantalla y marcan aria-busy', () => {
    render(<TaskListSkeleton />)
    const region = screen.getByRole('status')
    expect(region.getAttribute('aria-busy')).toBe('true')
    expect(region.textContent).toContain('Cargando tus tareas')
    cleanup()
    render(<BoardSkeleton />)
    expect(screen.getByRole('status').textContent).toContain('Cargando el tablero')
  })

  it('ErrorState es una alerta con «Reintentar»', async () => {
    const onRetry = vi.fn()
    render(<ErrorState title="No se pudo" message="Error del servidor (500)" onRetry={onRetry} />)
    expect(screen.getByRole('alert').textContent).toContain('Error del servidor (500)')
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(onRetry).toHaveBeenCalled()
  })

  it('mientras reintenta, el botón se desactiva', () => {
    render(<ErrorState title="x" message="y" onRetry={vi.fn()} retrying />)
    expect((screen.getByRole('button', { name: /Reintentando/ }) as HTMLButtonElement).disabled).toBe(true)
  })
})

describe('NotificationCenter (pantalla 41)', () => {
  const props = { loading: false, error: '', onMarkRead: vi.fn(), onOpenSettings: vi.fn() }

  it('agrupa en Hoy y Anteriores, marca todo como leído y cierra con Esc', async () => {
    const onMarkAllRead = vi.fn()
    const onClose = vi.fn()
    render(<NotificationCenter {...props} notifications={mockNotifications(7)} onMarkAllRead={onMarkAllRead} onClose={onClose} />)
    const dialog = screen.getByRole('dialog', { name: 'Notificaciones' })
    expect(within(dialog).getByRole('heading', { name: 'Hoy' })).toBeTruthy()
    expect(within(dialog).getByRole('heading', { name: 'Anteriores' })).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: 'Marcar todo como leído' }))
    expect(onMarkAllRead).toHaveBeenCalled()
    await userEvent.keyboard('{Escape}')
    expect(onClose).toHaveBeenCalled()
  })

  it('el aviso de «por revisar» usa el número REAL de Moodle', () => {
    render(<NotificationCenter {...props} notifications={mockNotifications(7)} onMarkAllRead={vi.fn()} onClose={vi.fn()} />)
    expect(screen.getByText('Tienes 7 cosas por revisar en Moodle')).toBeTruthy()
    cleanup()
    render(<NotificationCenter {...props} notifications={mockNotifications(0)} onMarkAllRead={vi.fn()} onClose={vi.fn()} />)
    expect(screen.queryByText(/por revisar en Moodle/)).toBeNull()
  })

  it('tocar un aviso lo marca como leído', async () => {
    const onMarkRead = vi.fn()
    render(<NotificationCenter {...props} onMarkRead={onMarkRead} notifications={mockNotifications(0)} onMarkAllRead={vi.fn()} onClose={vi.fn()} />)
    await userEvent.click(screen.getByRole('button', { name: /Informe de laboratorio de Redes/ }))
    expect(onMarkRead).toHaveBeenCalledWith('n1')
  })

  it('muestra carga y error', () => {
    render(<NotificationCenter {...props} loading notifications={[]} onMarkAllRead={vi.fn()} onClose={vi.fn()} />)
    expect(screen.getByRole('status').textContent).toContain('Cargando')
    cleanup()
    render(<NotificationCenter {...props} error="Sin conexión." notifications={[]} onMarkAllRead={vi.fn()} onClose={vi.fn()} />)
    expect(screen.getByRole('alert').textContent).toContain('Sin conexión.')
  })

  it('avisa que la lista es de ejemplo mientras el backend no sirva el endpoint', () => {
    render(<NotificationCenter {...props} notifications={[]} onMarkAllRead={vi.fn()} onClose={vi.fn()} />)
    expect(screen.getByText(/Datos de ejemplo/)).toBeTruthy()
  })
})

describe('DocumentsPage (pantalla 05, datos de ejemplo)', () => {
  it('avisa que son datos de ejemplo y filtra por texto', async () => {
    render(<DocumentsPage uploadHint={false} onUpload={vi.fn()} />)
    expect(screen.getByRole('note').textContent).toContain('Datos de ejemplo')
    await userEvent.type(screen.getByLabelText('Buscar en tus documentos'), 'wireshark')
    expect(screen.getByText('Guía de laboratorio Wireshark.pdf')).toBeTruthy()
    expect(screen.queryByText('Tema 4 — Capa de red.pdf')).toBeNull()
  })

  it('sin coincidencias lo dice; subir muestra «Próximamente»', async () => {
    const onUpload = vi.fn()
    const { rerender } = render(<DocumentsPage uploadHint={false} onUpload={onUpload} />)
    await userEvent.type(screen.getByLabelText('Buscar en tus documentos'), 'zzz')
    expect(screen.getByText(/Ningún documento coincide/)).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: /Arrastra un PDF/ }))
    expect(onUpload).toHaveBeenCalled()
    rerender(<DocumentsPage uploadHint onUpload={onUpload} />)
    expect(screen.getByRole('status').textContent).toContain('Próximamente')
  })
})

describe('AssistantPage (pantalla 06, datos de ejemplo)', () => {
  it('muestra la respuesta «Sin evidencia» y permite enviar una pregunta', async () => {
    render(<AssistantPage />)
    expect(screen.getAllByText(/Sin evidencia en tus documentos/).length).toBeGreaterThan(0)
    const send = screen.getByRole('button', { name: 'Enviar' }) as HTMLButtonElement
    expect(send.disabled).toBe(true)
    await userEvent.type(screen.getByLabelText(/Pregunta sobre tus PDFs/), '¿Qué es un socket?')
    await userEvent.click(send)
    expect(screen.getByText('¿Qué es un socket?')).toBeTruthy()
    expect(screen.getByText('Pensando…')).toBeTruthy()
    // La respuesta ficticia llega tras una pausa corta (~0,9 s).
    expect(await screen.findByText(/respuesta de ejemplo/, undefined, { timeout: 3000 })).toBeTruthy()
  })
})
