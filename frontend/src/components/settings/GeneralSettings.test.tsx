// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ApiResult } from '../../api/client'
import { DEFAULT_SETTINGS, type Settings } from '../../settings/types'
import { ok } from '../../utils/result'
import { GeneralSettings } from './GeneralSettings'

afterEach(cleanup)

function setup() {
  const update = vi.fn(async (patch: Partial<Settings>): Promise<ApiResult<Settings>> => ok({ ...DEFAULT_SETTINGS, ...patch }))
  render(<GeneralSettings settings={DEFAULT_SETTINGS} update={update} />)
  return update
}

describe('GeneralSettings (pantalla 28)', () => {
  it('prioridad por cercanía guarda autoPriority', async () => {
    const update = setup()
    await userEvent.click(screen.getByRole('switch', { name: /calcular la prioridad por cercanía/i }))
    expect(update).toHaveBeenCalledWith({ autoPriority: true })
  })

  // Es un Combo (v0.5, Figma 71): un botón que abre una lista con descripción por opción.
  it('prioridad por defecto: muestra la guardada y guarda la elegida', async () => {
    const update = setup()
    const combo = screen.getByRole('combobox', { name: 'Prioridad por defecto' })
    expect(combo.textContent).toContain('Media')
    await userEvent.click(combo)
    expect(screen.getByRole('option', { name: /Media/ }).getAttribute('aria-selected')).toBe('true')
    expect(screen.getByText('Aparece primero en Hoy y Próximas')).toBeTruthy()
    await userEvent.click(screen.getByRole('option', { name: /Alta/ }))
    expect(update).toHaveBeenCalledWith({ defaultPriority: 'high' })
  })

  it('prioridad por defecto: se maneja con el teclado y Esc no cambia nada', async () => {
    const update = setup()
    const combo = screen.getByRole('combobox', { name: 'Prioridad por defecto' })
    combo.focus()
    await userEvent.keyboard('{ArrowDown}{ArrowDown}{Enter}')
    expect(update).toHaveBeenCalledWith({ defaultPriority: 'low' })
    update.mockClear()
    await userEvent.keyboard('{ArrowDown}{Escape}')
    expect(update).not.toHaveBeenCalled()
  })

  it('formato de hora', async () => {
    const update = setup()
    await userEvent.selectOptions(screen.getByLabelText('Formato de hora'), '12h')
    expect(update).toHaveBeenCalledWith({ timeFormat: '12h' })
  })

  it('la materia por defecto es siempre «Sin materia» y no se puede cambiar (no es un ajuste)', () => {
    setup()
    const select = screen.getByLabelText('Materia por defecto') as HTMLSelectElement
    expect(select.disabled).toBe(true)
    expect(select.selectedOptions[0].textContent).toBe('Sin materia')
  })

  it('explica que sin hora vence a las 23:59', () => {
    setup()
    expect(screen.getByText(/vencen al final del día \(23:59\)/i)).toBeTruthy()
  })
})
