// @vitest-environment jsdom
import { renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { SettingsContextValue } from '../settings/SettingsContext'
import { DEFAULT_SETTINGS } from '../settings/types'
import { ok } from '../utils/result'
import { useTimezoneSync } from './useTimezoneSync'

const ctx = (over: Partial<SettingsContextValue> & { tz?: string } = {}): SettingsContextValue => ({
  settings: { ...DEFAULT_SETTINGS, timezone: over.tz ?? 'America/Guayaquil' },
  loading: false,
  error: '',
  update: vi.fn(async () => ok(DEFAULT_SETTINGS)),
  ...over,
})

describe('useTimezoneSync (Q-11)', () => {
  it('si la zona del navegador difiere de la de la cuenta, envía PUT { timezone }', () => {
    const c = ctx()
    renderHook(() => useTimezoneSync(c, 'Europe/Madrid'))
    expect(c.update).toHaveBeenCalledWith({ timezone: 'Europe/Madrid' })
  })

  it('si coinciden, no envía nada', () => {
    const c = ctx()
    renderHook(() => useTimezoneSync(c, 'America/Guayaquil'))
    expect(c.update).not.toHaveBeenCalled()
  })

  it('mientras los ajustes cargan no escribe (el valor de fábrica no es el del servidor)', () => {
    const c = ctx({ loading: true })
    renderHook(() => useTimezoneSync(c, 'Europe/Madrid'))
    expect(c.update).not.toHaveBeenCalled()
  })

  it('si la lectura de ajustes falló, no escribe a ciegas', () => {
    const c = ctx({ error: 'No se pudo cargar' })
    renderHook(() => useTimezoneSync(c, 'Europe/Madrid'))
    expect(c.update).not.toHaveBeenCalled()
  })

  it('una sola vez por zona: un re-render no repite el envío', () => {
    const c = ctx()
    const { rerender } = renderHook(() => useTimezoneSync(c, 'Europe/Madrid'))
    rerender()
    rerender()
    expect(c.update).toHaveBeenCalledTimes(1)
  })

  it('si el servidor lo rechaza (error) no reintenta en bucle', () => {
    const update = vi.fn(async () => ({ ok: false as const, error: { status: 400, message: 'zona no válida' } }))
    const c = ctx({ update })
    const { rerender } = renderHook(({ s }) => useTimezoneSync(s, 'Europe/Madrid'), { initialProps: { s: c } })
    rerender({ s: { ...c, error: 'zona no válida' } })
    rerender({ s: { ...c, error: '' } })
    expect(update).toHaveBeenCalledTimes(1)
  })

  it('sin zona del navegador usable, no toca la de la cuenta', () => {
    const c = ctx()
    renderHook(() => useTimezoneSync(c, ''))
    expect(c.update).not.toHaveBeenCalled()
  })
})
