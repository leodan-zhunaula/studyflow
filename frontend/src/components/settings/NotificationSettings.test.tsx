// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ApiResult } from '../../api/client'
import { DEFAULT_SETTINGS, type Settings } from '../../settings/types'
import { ok } from '../../utils/result'
import { NotificationSettings } from './NotificationSettings'

afterEach(cleanup)

function setup(settings: Settings = DEFAULT_SETTINGS) {
  const update = vi.fn(async (patch: Partial<Settings>): Promise<ApiResult<Settings>> => ok({ ...settings, ...patch }))
  render(<NotificationSettings settings={settings} update={update} />)
  return update
}

describe('NotificationSettings (pantalla 20)', () => {
  describe('dónde recibir avisos', () => {
    it('por defecto: solo dentro de StudyFlow', () => {
      setup()
      expect((screen.getByLabelText(/solo dentro de studyflow/i) as HTMLInputElement).checked).toBe(true)
    })

    it('elegir «dentro y fuera» guarda inAndOut', async () => {
      const update = setup()
      await userEvent.click(screen.getByLabelText(/dentro y fuera de la app/i))
      expect(update).toHaveBeenCalledWith({ notificationChannel: 'inAndOut' })
    })

    it('los canales externos están desactivados mientras el canal es «solo dentro»', () => {
      setup()
      expect((screen.getByRole('button', { name: 'Permitir' }) as HTMLButtonElement).disabled).toBe(true)
    })

    it('correo y app móvil son «Próximamente»', () => {
      setup()
      expect(screen.getAllByText('Próximamente')).toHaveLength(2)
    })
  })

  describe('cuánto antes avisarme', () => {
    it('muestra «1 día y 1 hora antes» con el valor por defecto', () => {
      setup()
      expect(screen.getByRole('combobox', { name: 'Cuánto antes avisarme' }).textContent).toContain('1 día y 1 hora antes')
    })

    it('cambiar la antelación guarda los minutos', async () => {
      const update = setup()
      await userEvent.click(screen.getByRole('combobox', { name: 'Cuánto antes avisarme' }))
      await userEvent.click(screen.getByRole('option', { name: '1 hora antes' }))
      expect(update).toHaveBeenCalledWith({ reminderOffsets: [60] })
    })

    it('unos minutos que no son un preset se muestran, no se pierden', async () => {
      setup({ ...DEFAULT_SETTINGS, reminderOffsets: [30] })
      const combo = screen.getByRole('combobox', { name: 'Cuánto antes avisarme' })
      expect(combo.textContent).toContain('30 min antes')
      await userEvent.click(combo)
      expect(screen.getByRole('option', { name: /30 min antes/ })).toBeTruthy()
    })
  })

  describe('a qué hora (hora específica o ventana)', () => {
    it('por defecto: hora específica 20:00, con la ventana desactivada', () => {
      setup()
      expect((screen.getByLabelText(/hora específica/i) as HTMLInputElement).checked).toBe(true)
      expect((screen.getByLabelText('Hora del recordatorio') as HTMLSelectElement).value).toBe('20:00')
      expect((screen.getByLabelText('Inicio de la ventana') as HTMLSelectElement).disabled).toBe(true)
    })

    it('cambiar la hora guarda fixedTime', async () => {
      const update = setup()
      await userEvent.selectOptions(screen.getByLabelText('Hora del recordatorio'), '19:30')
      expect(update).toHaveBeenCalledWith({ reminderDelivery: { mode: 'fixedTime', time: '19:30' } })
    })

    it('elegir «ventana horaria» guarda una ventana válida (08:00–21:00)', async () => {
      const update = setup()
      await userEvent.click(screen.getByLabelText(/ventana horaria/i))
      expect(update).toHaveBeenCalledWith({ reminderDelivery: { mode: 'window', from: '08:00', to: '21:00' } })
    })

    const windowSettings: Settings = { ...DEFAULT_SETTINGS, reminderDelivery: { mode: 'window', from: '08:00', to: '21:00' } }

    it('en modo ventana se pueden cambiar inicio y fin', async () => {
      const update = setup(windowSettings)
      await userEvent.selectOptions(screen.getByLabelText('Fin de la ventana'), '22:00')
      expect(update).toHaveBeenCalledWith({ reminderDelivery: { mode: 'window', from: '08:00', to: '22:00' } })
    })

    it('una ventana al revés se rechaza con un mensaje y NO se guarda', async () => {
      const update = setup(windowSettings)
      await userEvent.selectOptions(screen.getByLabelText('Inicio de la ventana'), '22:00')
      expect(screen.getByRole('alert').textContent).toMatch(/empezar antes de terminar/)
      expect(update).not.toHaveBeenCalled()
    })

    it('una ventana de 0 minutos (misma hora) también se rechaza', async () => {
      const update = setup(windowSettings)
      await userEvent.selectOptions(screen.getByLabelText('Fin de la ventana'), '08:00')
      expect(screen.getByRole('alert')).toBeTruthy()
      expect(update).not.toHaveBeenCalled()
    })

    it('corregir la ventana quita el error', async () => {
      const update = setup(windowSettings)
      await userEvent.selectOptions(screen.getByLabelText('Inicio de la ventana'), '22:00')
      await userEvent.selectOptions(screen.getByLabelText('Inicio de la ventana'), '09:00')
      expect(screen.queryByRole('alert')).toBeNull()
      expect(update).toHaveBeenCalledWith({ reminderDelivery: { mode: 'window', from: '09:00', to: '21:00' } })
    })
  })

  it('los interruptores de vencidas y de sincronización guardan su campo', async () => {
    const update = setup()
    await userEvent.click(screen.getByRole('switch', { name: /avisar de tareas vencidas/i }))
    expect(update).toHaveBeenCalledWith({ overdueDailyAlert: false })
    await userEvent.click(screen.getByRole('switch', { name: /avisar cuando moodle sincroniza/i }))
    expect(update).toHaveBeenCalledWith({ syncAlerts: false })
  })
})
