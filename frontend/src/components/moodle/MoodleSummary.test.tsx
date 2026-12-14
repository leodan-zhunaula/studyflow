// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { MoodleConnection } from '../../settings/types'
import { MoodleSummary } from './MoodleSummary'
import { NOW, at, connected } from './testData'

afterEach(cleanup)

function setup(connection: MoodleConnection) {
  const handlers = { onOpenReview: vi.fn(), onOpenSettings: vi.fn(), onOpenHelp: vi.fn() }
  render(<MoodleSummary connection={connection} now={NOW} timeFormat="24h" {...handlers} />)
  return handlers
}

describe('MoodleSummary — conectado (pantalla 07)', () => {
  it('estado «Conectado» y la regla de quién manda en cada campo', () => {
    setup(connected)
    expect(screen.getByText('Conectado')).toBeTruthy()
    expect(screen.getByText(/Moodle manda en título, descripción, fecha y materia/)).toBeTruthy()
    expect(screen.getByText(/El token nunca se muestra/)).toBeTruthy()
  })

  it('muestra los números de la última sincronización guardada por el backend', () => {
    setup(connected)
    expect(screen.getByText('Última sincronización · hoy 15:58')).toBeTruthy()
    for (const [value, label] of [['3', 'Nuevas'], ['5', 'Actualizadas'], ['13', 'Sin cambios'], ['2', 'Duplicados descartados']]) {
      const tile = screen.getByText(label).parentElement as HTMLElement
      expect(tile.textContent).toBe(`${value}${label}`)
    }
    expect(screen.getByText(/24 eventos leídos; además, 1 ignorado porque lo descartaste y 2 materias nuevas para nombrar/)).toBeTruthy()
  })

  it('sin ninguna sincronización todavía lo dice (no inventa ceros)', () => {
    setup({ ...connected, lastSyncSummary: null, lastSyncAt: null, lastSyncEvents: null })
    expect(screen.getByText(/Todavía no hay una sincronización correcta/)).toBeTruthy()
    expect(screen.queryByText('Nuevas')).toBeNull()
  })

  it('«Pendiente de revisión» lista solo los tipos con avisos y el total', () => {
    setup(connected)
    expect(screen.getByRole('heading', { name: 'Pendiente de revisión' }).nextElementSibling?.textContent).toBe('5')
    expect(screen.getByRole('button', { name: 'Revisar Ya no está en Moodle' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Revisar Posible duplicado' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Revisar Cambió en Moodle' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Revisar Materias' })).toBeNull() // 0 avisos
  })

  it('«Revisar» abre la pestaña de ese tipo', async () => {
    const { onOpenReview } = setup(connected)
    await userEvent.click(screen.getByRole('button', { name: 'Revisar Cambió en Moodle' }))
    expect(onOpenReview).toHaveBeenCalledWith('changed')
  })

  it('«Ir a Revisión» abre la primera pestaña con avisos', async () => {
    const { onOpenReview } = setup({ ...connected, reviewCount: 1, reviewCounts: { missing: 0, duplicate: 0, changed: 1, subject: 0 } })
    await userEvent.click(screen.getByRole('button', { name: 'Ir a Revisión' }))
    expect(onOpenReview).toHaveBeenCalledWith('changed')
  })

  it('sin avisos: «Todo revisado»', () => {
    setup({ ...connected, reviewCount: 0, reviewCounts: { missing: 0, duplicate: 0, changed: 0, subject: 0 } })
    expect(screen.getByText(/Todo revisado: no hay nada pendiente/)).toBeTruthy()
  })

  it('«Configurar» lleva a Configuración', async () => {
    const { onOpenSettings } = setup(connected)
    await userEvent.click(screen.getByRole('button', { name: /configurar/i }))
    expect(onOpenSettings).toHaveBeenCalled()
  })
})

describe('MoodleSummary — sin configurar (pantalla 36)', () => {
  const empty: MoodleConnection = { ...connected, configured: false, domain: null, lastSyncAt: null, lastSyncEvents: null, lastSyncSummary: null, reviewCount: 0, reviewCounts: { missing: 0, duplicate: 0, changed: 0, subject: 0 } }

  it('invita a conectar y explica que la URL se guarda cifrada', () => {
    setup(empty)
    expect(screen.getByText('Sin configurar')).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Conecta tu calendario de Moodle' })).toBeTruthy()
    expect(screen.getByText(/solo la guarda cifrada y nunca vuelve a mostrarla/)).toBeTruthy()
  })

  it('«Configurar Moodle» y «¿Cómo obtengo la URL?» llevan a Configuración y a la ayuda', async () => {
    const { onOpenSettings, onOpenHelp } = setup(empty)
    await userEvent.click(screen.getByRole('button', { name: 'Configurar Moodle' }))
    await userEvent.click(screen.getByRole('button', { name: /cómo obtengo la url/i }))
    expect(onOpenSettings).toHaveBeenCalled()
    expect(onOpenHelp).toHaveBeenCalled()
  })

  it('no muestra tarjetas de sincronización ni de revisión', () => {
    setup(empty)
    expect(screen.queryByText('Pendiente de revisión')).toBeNull()
    expect(screen.queryByText(/Última sincronización/)).toBeNull()
  })
})

describe('MoodleSummary — con error (pantalla 37)', () => {
  const failed: MoodleConnection = { ...connected, lastSyncAt: at(11, 21, 10), lastError: { message: 'El campus rechazó la URL del calendario.', at: at(12, 15, 58) } }

  it('muestra el aviso con role=alert, el mensaje del backend y «Actualizar URL»', async () => {
    const { onOpenSettings } = setup(failed)
    const alert = screen.getByRole('alert')
    expect(alert.textContent).toContain('No pudimos sincronizar con Moodle')
    expect(alert.textContent).toContain('El campus rechazó la URL del calendario.')
    expect(alert.textContent).toContain('Tus tareas no se han tocado')
    await userEvent.click(screen.getByRole('button', { name: 'Actualizar URL' }))
    expect(onOpenSettings).toHaveBeenCalled()
  })

  it('el estado pasa a «Error de conexión» y el último resumen sigue siendo el de la correcta', () => {
    setup(failed)
    expect(screen.getByText('Error de conexión')).toBeTruthy()
    expect(screen.getByText('Última sincronización correcta · ayer 21:10')).toBeTruthy()
  })
})
