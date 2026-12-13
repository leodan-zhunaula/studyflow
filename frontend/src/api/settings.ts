import type { Settings } from '../settings/types'
import { request, type ApiResult } from './client'
import { USE_MOCKS } from './mode'
import { getSettingsMock, updateSettingsMock } from './mocks/settings.mock'

// GET /api/settings → 200 Settings (contrato § 3.4)
export function getSettings(): Promise<ApiResult<Settings>> {
  return USE_MOCKS ? getSettingsMock() : request<Settings>('/settings')
}

// PUT /api/settings → 200 Settings. Solo se envía el campo que cambió: las
// pantallas de Configuración dicen «Se guarda automáticamente».
export function updateSettings(patch: Partial<Settings>): Promise<ApiResult<Settings>> {
  return USE_MOCKS ? updateSettingsMock(patch) : request<Settings>('/settings', { method: 'PUT', body: JSON.stringify(patch) })
}
