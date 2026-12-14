// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ApiResult } from '../../api/client'
import type { MoodleConnection } from '../../settings/types'
import { err, ok } from '../../utils/result'
import { MoodleUrlField } from './MoodleUrlField'

afterEach(cleanup)

const TOKEN = 'TOKEN-SECRETO-123'
const URL_OK = `https://aulavirtual.ug.edu.ec/calendar/export_execute.php?userid=7&authtoken=${TOKEN}`

const empty: MoodleConnection = { configured: false, domain: null, lastSyncAt: null, lastSyncEvents: null, lastError: null, lastSyncSummary: null, reviewCount: 0, reviewCounts: { missing: 0, duplicate: 0, changed: 0, subject: 0 } }
const connected: MoodleConnection = { ...empty, configured: true, domain: 'aulavirtual.ug.edu.ec', lastSyncEvents: 24 }

function setup(connection: MoodleConnection, overrides: Partial<Parameters<typeof MoodleUrlField>[0]> = {}) {
  const props = {
    connection,
    onSave: vi.fn(async (): Promise<ApiResult<MoodleConnection>> => ok(connected)),
    onTest: vi.fn(async (): Promise<ApiResult<{ ok: true; events: number }>> => ok({ ok: true, events: 24 })),
    onDisconnect: vi.fn(async (): Promise<ApiResult<void>> => ok(undefined)),
    onOpenHelp: vi.fn(),
    ...overrides,
  }
  const view = render(<MoodleUrlField {...props} />)
  return { ...props, ...view }
}

describe('MoodleUrlField — conectar (sin configurar)', () => {
  it('muestra un campo ENMASCARADO (como una contraseña)', () => {
    setup(empty)
    expect((screen.getByLabelText(/url del calendario/i) as HTMLInputElement).type).toBe('password')
  })

  it('«Mostrar» revela lo escrito y «Ocultar» lo vuelve a enmascarar', async () => {
    setup(empty)
    const input = screen.getByLabelText(/url del calendario/i) as HTMLInputElement
    await userEvent.click(screen.getByRole('button', { name: 'Mostrar' }))
    expect(input.type).toBe('text')
    await userEvent.click(screen.getByRole('button', { name: 'Ocultar' }))
    expect(input.type).toBe('password')
  })

  it('guarda la URL (recortada) y avisa con ella', async () => {
    const { onSave } = setup(empty)
    await userEvent.type(screen.getByLabelText(/url del calendario/i), `  ${URL_OK}  `)
    await userEvent.click(screen.getByRole('button', { name: 'Guardar y probar' }))
    expect(onSave).toHaveBeenCalledWith(URL_OK)
  })

  it('Intro en el campo también guarda', async () => {
    const { onSave } = setup(empty)
    await userEvent.type(screen.getByLabelText(/url del calendario/i), `${URL_OK}{Enter}`)
    expect(onSave).toHaveBeenCalledTimes(1)
  })

  it('un campo vacío no llama al backend y lo explica', async () => {
    const { onSave } = setup(empty)
    await userEvent.click(screen.getByRole('button', { name: 'Guardar y probar' }))
    expect(onSave).not.toHaveBeenCalled()
    expect(screen.getByRole('alert').textContent).toMatch(/pega la url/i)
  })

  it('una URL que no es https no llega al backend', async () => {
    const { onSave } = setup(empty)
    await userEvent.type(screen.getByLabelText(/url del calendario/i), 'http://aula.test/calendar/export_execute.php')
    await userEvent.click(screen.getByRole('button', { name: 'Guardar y probar' }))
    expect(onSave).not.toHaveBeenCalled()
    expect(screen.getByRole('alert').textContent).toMatch(/https:\/\//)
  })

  it('si el backend rechaza la URL, muestra SU mensaje bajo el campo y marca el error', async () => {
    const onSave = vi.fn(async (): Promise<ApiResult<MoodleConnection>> => err({ status: 400, message: 'No pudimos leer un calendario en esa URL.' }))
    setup(empty, { onSave })
    await userEvent.type(screen.getByLabelText(/url del calendario/i), URL_OK)
    await userEvent.click(screen.getByRole('button', { name: 'Guardar y probar' }))
    expect(screen.getByRole('alert').textContent).toContain('No pudimos leer un calendario')
    expect(screen.getByLabelText(/url del calendario/i).getAttribute('aria-invalid')).toBe('true')
  })

  it('el mensaje de error nunca repite la URL escrita', async () => {
    const onSave = vi.fn(async (): Promise<ApiResult<MoodleConnection>> => err({ status: 400, message: 'No pudimos leer un calendario en esa URL.' }))
    setup(empty, { onSave })
    await userEvent.type(screen.getByLabelText(/url del calendario/i), URL_OK)
    await userEvent.click(screen.getByRole('button', { name: 'Guardar y probar' }))
    expect(screen.getByRole('alert').textContent).not.toContain(TOKEN)
  })

  it('la ayuda abre el panel «¿Dónde encuentro esta URL?»', async () => {
    const { onOpenHelp } = setup(empty)
    await userEvent.click(screen.getByRole('button', { name: /dónde encuentro/i }))
    expect(onOpenHelp).toHaveBeenCalled()
  })
})

describe('MoodleUrlField — conectada (solo escritura)', () => {
  it('NUNCA muestra la URL: solo «Guardada para <dominio>»', () => {
    const { container } = setup(connected)
    expect(screen.getByText(/Guardada para aulavirtual\.ug\.edu\.ec · por seguridad no se vuelve a mostrar/)).toBeTruthy()
    expect(container.querySelector('input')).toBeNull()
    expect(container.textContent).not.toMatch(/https?:\/\//)
    expect(container.textContent).not.toContain('authtoken')
    expect(screen.getByText('Conectado · 24 eventos encontrados')).toBeTruthy()
  })

  it('«Probar conexión» muestra el resultado', async () => {
    const { onTest } = setup(connected)
    await userEvent.click(screen.getByRole('button', { name: 'Probar conexión' }))
    expect(onTest).toHaveBeenCalledWith()
    expect(await screen.findByText(/Conexión correcta · 24 eventos/)).toBeTruthy()
  })

  it('«Probar conexión» que falla muestra el error del backend', async () => {
    const onTest = vi.fn(async (): Promise<ApiResult<{ ok: true; events: number }>> => err({ status: 504, message: 'Moodle tardó demasiado en responder.' }))
    setup(connected, { onTest })
    await userEvent.click(screen.getByRole('button', { name: 'Probar conexión' }))
    expect((await screen.findByRole('alert')).textContent).toContain('Moodle tardó demasiado')
  })

  it('con un error de sincronización lo muestra (sin la URL)', () => {
    setup({ ...connected, lastError: { message: 'Moodle no responde.', at: '2026-12-12T10:00:00.000Z' } })
    expect(screen.getByText(/No se pudo sincronizar: Moodle no responde\./)).toBeTruthy()
  })

  it('«Cambiar URL» abre el campo VACÍO (no precarga la anterior) y Cancelar la conserva', async () => {
    const { onSave } = setup(connected)
    await userEvent.click(screen.getByRole('button', { name: 'Cambiar URL' }))
    expect((screen.getByLabelText(/url del calendario/i) as HTMLInputElement).value).toBe('')
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(screen.getByText(/Guardada para aulavirtual\.ug\.edu\.ec/)).toBeTruthy()
    expect(onSave).not.toHaveBeenCalled()
  })

  it('cambiar la URL guarda la nueva y vuelve al estado bloqueado', async () => {
    const { onSave } = setup(connected)
    await userEvent.click(screen.getByRole('button', { name: 'Cambiar URL' }))
    await userEvent.type(screen.getByLabelText(/url del calendario/i), URL_OK)
    await userEvent.click(screen.getByRole('button', { name: 'Guardar nueva URL' }))
    expect(onSave).toHaveBeenCalledWith(URL_OK)
    expect(screen.queryByLabelText(/url del calendario/i, { selector: 'input' })).toBeNull()
  })

  it('si la nueva URL falla, sigue mostrando el campo con el error (la anterior se conserva)', async () => {
    const onSave = vi.fn(async (): Promise<ApiResult<MoodleConnection>> => err({ status: 400, message: 'URL no válida.' }))
    setup(connected, { onSave })
    await userEvent.click(screen.getByRole('button', { name: 'Cambiar URL' }))
    await userEvent.type(screen.getByLabelText(/url del calendario/i), URL_OK)
    await userEvent.click(screen.getByRole('button', { name: 'Guardar nueva URL' }))
    expect(screen.getByRole('alert').textContent).toContain('URL no válida.')
  })
})

describe('MoodleUrlField — foco (teclado)', () => {
  it('«Cambiar URL» lleva el foco al campo: se puede escribir sin hacer otro clic', async () => {
    const { onSave } = setup(connected)
    await userEvent.click(screen.getByRole('button', { name: 'Cambiar URL' }))
    expect(document.activeElement).toBe(screen.getByLabelText(/url del calendario/i))
    await userEvent.keyboard(`${URL_OK}{Enter}`)
    expect(onSave).toHaveBeenCalledWith(URL_OK)
  })

  it('Esc cancela el cambio y el foco vuelve a «Cambiar URL»', async () => {
    setup(connected)
    await userEvent.click(screen.getByRole('button', { name: 'Cambiar URL' }))
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByLabelText(/url del calendario/i, { selector: 'input' })).toBeNull()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Cambiar URL' }))
  })

  it('Cancelar también devuelve el foco a «Cambiar URL»', async () => {
    setup(connected)
    await userEvent.click(screen.getByRole('button', { name: 'Cambiar URL' }))
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Cambiar URL' }))
  })

  it('al conectar por primera vez el foco pasa a «Probar conexión» (el campo desaparece)', () => {
    const props = { onSave: vi.fn(), onTest: vi.fn(), onDisconnect: vi.fn(), onOpenHelp: vi.fn() }
    const { rerender } = render(<MoodleUrlField connection={empty} {...props} />)
    rerender(<MoodleUrlField connection={connected} {...props} />)
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Probar conexión' }))
  })

  it('al abrir la pantalla sin conexión NO roba el foco', () => {
    setup(empty)
    expect(document.activeElement).toBe(document.body)
  })
})

describe('MoodleUrlField — anuncios para lectores de pantalla', () => {
  it('al guardar anuncia el dominio (nunca la URL)', async () => {
    setup(empty)
    await userEvent.type(screen.getByLabelText(/url del calendario/i), URL_OK)
    await userEvent.click(screen.getByRole('button', { name: 'Guardar y probar' }))
    const live = (await screen.findAllByRole('status')).map((el) => el.textContent).join(' ')
    expect(live).toContain('URL guardada. Moodle conectado a aulavirtual.ug.edu.ec.')
    expect(live).not.toContain(TOKEN)
  })

  it('al desconectar lo anuncia', async () => {
    setup(connected)
    await userEvent.click(screen.getByRole('button', { name: 'Desconectar' }))
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Desconectar' }))
    expect((await screen.findAllByRole('status')).map((el) => el.textContent).join(' ')).toContain('Moodle desconectado')
  })
})

describe('MoodleUrlField — desconectar', () => {
  it('pide confirmación y no desconecta hasta confirmar', async () => {
    const { onDisconnect } = setup(connected)
    await userEvent.click(screen.getByRole('button', { name: 'Desconectar' }))
    expect(screen.getByRole('dialog').textContent).toMatch(/las tareas que ya importaste se quedan/i)
    expect(onDisconnect).not.toHaveBeenCalled()

    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(onDisconnect).not.toHaveBeenCalled()
  })

  it('confirmar desconecta', async () => {
    const { onDisconnect } = setup(connected)
    await userEvent.click(screen.getByRole('button', { name: 'Desconectar' }))
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Desconectar' }))
    expect(onDisconnect).toHaveBeenCalledTimes(1)
  })

  it('si falla, el diálogo sigue abierto y explica por qué', async () => {
    const onDisconnect = vi.fn(async (): Promise<ApiResult<void>> => err({ status: 500, message: 'Error del servidor.' }))
    setup(connected, { onDisconnect })
    await userEvent.click(screen.getByRole('button', { name: 'Desconectar' }))
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Desconectar' }))
    expect((await screen.findByRole('alert')).textContent).toContain('Error del servidor.')
    expect(screen.getByRole('dialog')).toBeTruthy()
  })

  it('Esc cierra el diálogo sin desconectar', async () => {
    const { onDisconnect } = setup(connected)
    await userEvent.click(screen.getByRole('button', { name: 'Desconectar' }))
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(onDisconnect).not.toHaveBeenCalled()
  })
})

