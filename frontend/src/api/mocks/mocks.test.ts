import { beforeEach, describe, expect, it } from 'vitest'
import { disconnectMoodleMock, getMoodleConnectionMock, peekSavedUrlForTests, resetMoodleConnectionMock, saveMoodleUrlMock, testMoodleConnectionMock } from './moodleConnection.mock'
import { getSettingsMock, resetSettingsMock, updateSettingsMock } from './settings.mock'

const GOOD_URL = 'https://aulavirtual.ug.edu.ec/calendar/export_execute.php?userid=7&authtoken=SECRETO123&preset_what=all'

beforeEach(() => {
  resetSettingsMock()
  resetMoodleConnectionMock()
})

describe('settings mock (contrato § 3.4)', () => {
  it('nace con los valores por defecto del contrato', async () => {
    const r = await getSettingsMock()
    expect(r.ok && r.value).toMatchObject({ syncOnOpen: true, missingTaskMode: 'keep', autoDeleteDays: null, timeFormat: '24h', timezone: 'America/Guayaquil', reminderOffsets: [1440, 60] })
  })

  it('PUT aplica solo los campos enviados y devuelve el objeto completo', async () => {
    const r = await updateSettingsMock({ syncOnOpen: false })
    expect(r.ok && r.value.syncOnOpen).toBe(false)
    expect(r.ok && r.value.timeFormat).toBe('24h')
  })

  it('400 si autoDelete tiene menos de 3 días, y no cambia nada', async () => {
    const r = await updateSettingsMock({ missingTaskMode: 'autoDelete', autoDeleteDays: 2 })
    expect(r).toMatchObject({ ok: false, error: { status: 400 } })
    const after = await getSettingsMock()
    expect(after.ok && after.value.missingTaskMode).toBe('keep')
  })

  it('al volver a «keep», autoDeleteDays vuelve a null', async () => {
    await updateSettingsMock({ missingTaskMode: 'autoDelete', autoDeleteDays: 7 })
    const r = await updateSettingsMock({ missingTaskMode: 'keep' })
    expect(r.ok && r.value.autoDeleteDays).toBeNull()
  })

  it('400 con una ventana al revés', async () => {
    const r = await updateSettingsMock({ reminderDelivery: { mode: 'window', from: '21:00', to: '08:00' } })
    expect(r).toMatchObject({ ok: false, error: { status: 400 } })
  })
})

describe('conexión con Moodle mock (contrato § 3.5)', () => {
  it('empieza sin configurar', async () => {
    const r = await getMoodleConnectionMock()
    expect(r.ok && r.value).toMatchObject({ configured: false, domain: null })
  })

  it('guardar una URL válida devuelve SOLO el dominio, nunca la URL ni el token', async () => {
    const r = await saveMoodleUrlMock(GOOD_URL)
    expect(r.ok && r.value).toMatchObject({ configured: true, domain: 'aulavirtual.ug.edu.ec' })
    const everything = JSON.stringify([r, await getMoodleConnectionMock()])
    expect(everything).not.toContain('SECRETO123')
    expect(everything).not.toContain('authtoken')
    expect(everything).not.toContain('export_execute')
  })

  it.each([
    ['http://aulavirtual.ug.edu.ec/calendar/export_execute.php', 'no es https'],
    ['https://aulavirtual.ug.edu.ec/otra/pagina', 'no es un calendario'],
    ['esto no es una url', 'no es una URL'],
    ['', 'vacía'],
  ])('rechaza con 400 una URL %s (%s) y conserva la anterior', async (url) => {
    await saveMoodleUrlMock(GOOD_URL)
    const r = await saveMoodleUrlMock(url)
    expect(r).toMatchObject({ ok: false, error: { status: 400 } })
    expect(!r.ok && r.error.message).toMatch(/Exportar calendario/)
    expect(peekSavedUrlForTests()).toBe(GOOD_URL)
    const status = await getMoodleConnectionMock()
    expect(status.ok && status.value.configured).toBe(true)
  })

  it('probar sin URL y sin conexión da 503; con la guardada da 24 eventos', async () => {
    expect(await testMoodleConnectionMock()).toMatchObject({ ok: false, error: { status: 503 } })
    await saveMoodleUrlMock(GOOD_URL)
    expect(await testMoodleConnectionMock()).toEqual({ ok: true, value: { ok: true, events: 24 } })
  })

  it('probar una URL mala antes de guardarla da 502', async () => {
    expect(await testMoodleConnectionMock('https://x.test/nada')).toMatchObject({ ok: false, error: { status: 502 } })
  })

  it('desconectar borra la URL y vuelve a «sin configurar»', async () => {
    await saveMoodleUrlMock(GOOD_URL)
    await disconnectMoodleMock()
    expect(peekSavedUrlForTests()).toBeNull()
    const r = await getMoodleConnectionMock()
    expect(r.ok && r.value.configured).toBe(false)
  })
})
