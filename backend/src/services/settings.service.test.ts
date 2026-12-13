import { beforeEach, describe, expect, it } from 'vitest'
import { InMemorySettingsRepository } from '../repositories/settings.repository.js'
import { DEFAULT_SETTINGS } from '../types/index.js'
import { SettingsService } from './settings.service.js'

const USER_A = '11111111-1111-4111-8111-111111111111'
const USER_B = '22222222-2222-4222-8222-222222222222'

describe('SettingsService (caja blanca)', () => {
  let service: SettingsService

  beforeEach(() => {
    service = new SettingsService(new InMemorySettingsRepository())
  })

  it('devuelve valores por defecto al consultar por primera vez', async () => {
    const res = await service.getSettings(USER_A)
    expect(res.ok && res.value).toEqual(DEFAULT_SETTINGS)
  })

  it('valor límite: autoDeleteDays = 3 es válido; < 3, decimal, null o ausente con autoDelete da 400', async () => {
    const okBoundary = await service.updateSettings(
      { missingTaskMode: 'autoDelete', autoDeleteDays: 3 },
      USER_A,
    )
    expect(okBoundary.ok && okBoundary.value).toMatchObject({
      missingTaskMode: 'autoDelete',
      autoDeleteDays: 3,
    })

    for (const invalid of [2, 0, -5, 3.5, null]) {
      const res = await service.updateSettings(
        { missingTaskMode: 'autoDelete', autoDeleteDays: invalid as number | null },
        USER_A,
      )
      expect(res.ok).toBe(false)
      if (!res.ok) {
        expect(res.error.statusCode).toBe(400)
        expect(res.error.field).toBe('autoDeleteDays')
      }
    }

    // Si en USER_B (que está en 'keep' con autoDeleteDays null) se activa autoDelete sin días → 400
    const missingDays = await service.updateSettings({ missingTaskMode: 'autoDelete' }, USER_B)
    expect(missingDays.ok).toBe(false)
    if (!missingDays.ok) expect(missingDays.error.statusCode).toBe(400)
  })

  it('cambiar de autoDelete a keep limpia autoDeleteDays a null', async () => {
    await service.updateSettings({ missingTaskMode: 'autoDelete', autoDeleteDays: 7 }, USER_A)
    const backToKeep = await service.updateSettings({ missingTaskMode: 'keep' }, USER_A)
    expect(backToKeep.ok && backToKeep.value).toMatchObject({
      missingTaskMode: 'keep',
      autoDeleteDays: null,
    })
  })

  it('valida zona horaria IANA', async () => {
    const okTz = await service.updateSettings({ timezone: 'Europe/Madrid' }, USER_A)
    expect(okTz.ok && okTz.value.timezone).toBe('Europe/Madrid')

    for (const bad of ['', '   ', 'Mars/Olympus', 123]) {
      const res = await service.updateSettings({ timezone: bad as string }, USER_A)
      expect(res.ok).toBe(false)
      if (!res.ok) expect(res.error.statusCode).toBe(400)
    }
  })

  it('valida reminderOffsets (no vacío, enteros >= 0)', async () => {
    const okOffsets = await service.updateSettings({ reminderOffsets: [0, 60, 1440] }, USER_A)
    expect(okOffsets.ok && okOffsets.value.reminderOffsets).toEqual([0, 60, 1440])

    for (const bad of [[], [-1], [1.5], ['60'], 'invalid']) {
      const res = await service.updateSettings({ reminderOffsets: bad as number[] }, USER_A)
      expect(res.ok).toBe(false)
      if (!res.ok) expect(res.error.statusCode).toBe(400)
    }
  })

  it('valida reminderDelivery en modo fixedTime y window (from < to)', async () => {
    const okFixed = await service.updateSettings(
      { reminderDelivery: { mode: 'fixedTime', time: '00:00' } },
      USER_A,
    )
    expect(okFixed.ok).toBe(true)

    const okWindow = await service.updateSettings(
      { reminderDelivery: { mode: 'window', from: '08:00', to: '20:00' } },
      USER_A,
    )
    expect(okWindow.ok).toBe(true)

    for (const bad of [
      null,
      [],
      { mode: 'other' },
      { mode: 'fixedTime', time: '24:00' },
      { mode: 'fixedTime', time: '8:00' },
      { mode: 'window', from: '20:00', to: '20:00' },
      { mode: 'window', from: '21:00', to: '08:00' },
      { mode: 'window', from: 'bad', to: '20:00' },
      { mode: 'window', from: '08:00', to: 'bad' },
    ]) {
      const res = await service.updateSettings({ reminderDelivery: bad as never }, USER_A)
      expect(res.ok).toBe(false)
      if (!res.ok) expect(res.error.statusCode).toBe(400)
    }
  })

  it('rechaza tipos y enums inválidos en los demás campos', async () => {
    for (const payload of [
      null,
      [],
      { syncOnOpen: 'true' },
      { autoPriority: 1 },
      { overdueDailyAlert: 'no' },
      { syncAlerts: null },
      { missingTaskMode: 'delete' },
      { defaultPriority: 'urgent' },
      { timeFormat: 'military' },
      { weekStartsOn: 'tuesday' },
      { university: 42 },
      { notificationChannel: 'email' },
    ]) {
      const res = await service.updateSettings(payload as never, USER_A)
      expect(res.ok).toBe(false)
      if (!res.ok) expect(res.error.statusCode).toBe(400)
    }
  })
})
