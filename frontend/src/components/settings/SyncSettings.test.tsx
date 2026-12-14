// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ApiResult } from '../../api/client'
import { DEFAULT_SETTINGS, type MoodleConnection, type Settings } from '../../settings/types'
import { ok } from '../../utils/result'
import { SyncSettings } from './SyncSettings'

afterEach(cleanup)

const connected: MoodleConnection = { configured: true, domain: 'aulavirtual.ug.edu.ec', lastSyncAt: null, lastSyncEvents: 24, lastError: null, lastSyncSummary: null, reviewCount: 0, reviewCounts: { missing: 0, duplicate: 0, changed: 0, subject: 0 } }

function setup(settings: Settings = DEFAULT_SETTINGS, connection: MoodleConnection | null = connected) {
  const update = vi.fn(async (patch: Partial<Settings>): Promise<ApiResult<Settings>> => ok({ ...settings, ...patch }))
  render(
    <SyncSettings
      settings={settings}
      update={update}
      connection={connection}
      connectionError=""
      onSaveUrl={vi.fn(async () => ok(connected))}
      onTest={vi.fn(async () => ok({ ok: true as const, events: 24 }))}
      onDisconnect={vi.fn(async () => ok(undefined))}
    />,
  )
  return update
}

describe('SyncSettings (pantallas 14, 19, 21)', () => {
  it('«Sincronizar al abrir la app» guarda solo ese campo', async () => {
    const update = setup()
    await userEvent.click(screen.getByRole('switch', { name: /sincronizar al abrir la app/i }))
    expect(update).toHaveBeenCalledWith({ syncOnOpen: false })
  })

  it('el tooltip dice qué campos sobrescribe Moodle', () => {
    setup()
    expect(screen.getByRole('tooltip', { hidden: true }).textContent).toMatch(/título, descripción, fecha de entrega y materia/i)
    expect(screen.getByRole('tooltip', { hidden: true }).textContent).toMatch(/prioridad y completada/i)
  })

  it('Google Calendar aparece desactivado como «Próximamente»', () => {
    setup()
    expect((screen.getByRole('button', { name: 'Próximamente' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('«¿Dónde encuentro esta URL?» abre la ayuda y se cierra con Esc', async () => {
    setup()
    await userEvent.click(screen.getByRole('button', { name: /dónde encuentro/i }))
    expect(screen.getByRole('dialog', { name: /conectar moodle en 5 pasos/i })).toBeTruthy()
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('mientras carga la conexión lo dice', () => {
    setup(DEFAULT_SETTINGS, null)
    expect(screen.getByRole('status').textContent).toMatch(/cargando/i)
  })

  describe('cuando una tarea ya no está en Moodle (mínimo 3 días)', () => {
    it('por defecto mantiene hasta revisar y no muestra el campo de días', () => {
      setup()
      expect((screen.getByLabelText(/cuando una tarea ya no está en moodle/i) as HTMLSelectElement).value).toBe('keep')
      expect(screen.queryByLabelText('Borrar tras')).toBeNull()
    })

    it('elegir borrado automático propone 7 días (válido) y guarda', async () => {
      const update = setup()
      await userEvent.selectOptions(screen.getByLabelText(/cuando una tarea ya no está en moodle/i), 'autoDelete')
      expect(update).toHaveBeenCalledWith({ missingTaskMode: 'autoDelete', autoDeleteDays: 7 })
    })

    const autoDelete: Settings = { ...DEFAULT_SETTINGS, missingTaskMode: 'autoDelete', autoDeleteDays: 7 }

    it('rechaza 2 días: explica el mínimo y NO guarda', async () => {
      const update = setup(autoDelete)
      const days = screen.getByLabelText('Borrar tras')
      await userEvent.clear(days)
      await userEvent.type(days, '2')
      await userEvent.tab()
      expect(screen.getByRole('alert').textContent).toMatch(/al menos 3 días/)
      expect(update).not.toHaveBeenCalled()
      expect(days.getAttribute('aria-invalid')).toBe('true')
    })

    it('acepta 3 días (el límite) y guarda al salir del campo', async () => {
      const update = setup(autoDelete)
      const days = screen.getByLabelText('Borrar tras')
      await userEvent.clear(days)
      await userEvent.type(days, '3')
      await userEvent.tab()
      expect(update).toHaveBeenCalledWith({ missingTaskMode: 'autoDelete', autoDeleteDays: 3 })
      expect(screen.queryByRole('alert')).toBeNull()
    })

    it('un campo vacío tampoco se guarda', async () => {
      const update = setup(autoDelete)
      const days = screen.getByLabelText('Borrar tras')
      await userEvent.clear(days)
      await userEvent.tab()
      expect(screen.getByRole('alert')).toBeTruthy()
      expect(update).not.toHaveBeenCalled()
    })

    it('Intro también guarda', async () => {
      const update = setup(autoDelete)
      const days = screen.getByLabelText('Borrar tras')
      await userEvent.clear(days)
      await userEvent.type(days, '10{Enter}')
      expect(update).toHaveBeenCalledWith({ missingTaskMode: 'autoDelete', autoDeleteDays: 10 })
    })

    it('volver a «mantener» pone los días en null', async () => {
      const update = setup(autoDelete)
      await userEvent.selectOptions(screen.getByLabelText(/cuando una tarea ya no está en moodle/i), 'keep')
      expect(update).toHaveBeenCalledWith({ missingTaskMode: 'keep', autoDeleteDays: null })
    })
  })
})
