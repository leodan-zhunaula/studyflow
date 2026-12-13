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

  it('prioridad por defecto', async () => {
    const update = setup()
    expect((screen.getByLabelText('Prioridad por defecto') as HTMLSelectElement).value).toBe('medium')
    await userEvent.selectOptions(screen.getByLabelText('Prioridad por defecto'), 'high')
    expect(update).toHaveBeenCalledWith({ defaultPriority: 'high' })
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
