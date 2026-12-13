import { DEFAULT_SETTINGS, type Settings } from '../../settings/types'
import { validateSettings } from '../../utils/settingsRules'
import { err, ok } from '../../utils/result'
import type { ApiResult } from '../client'

// =============================================================================
// api/mocks/settings.mock.ts — GET/PUT /api/settings simulados
// =============================================================================
// MOCK hasta que el backend implemente GET/PUT /api/settings (hito 3 del plan).
// Imita el contrato (§ 3.4): `GET` devuelve el objeto completo y `PUT` aplica solo
// los campos enviados, validando igual que el backend (400 con { error }).
// El estado vive en memoria: se pierde al recargar la página.
// -----------------------------------------------------------------------------

let state: Settings = structuredClone(DEFAULT_SETTINGS)

// Solo para las pruebas: vuelve al estado inicial.
export function resetSettingsMock(): void {
  state = structuredClone(DEFAULT_SETTINGS)
}

export async function getSettingsMock(): Promise<ApiResult<Settings>> {
  return ok(structuredClone(state))
}

export async function updateSettingsMock(patch: Partial<Settings>): Promise<ApiResult<Settings>> {
  const message = validateSettings(patch, state)
  if (message) return err({ status: 400, message })

  // Si el modo vuelve a «keep», los días dejan de aplicar (contrato: null en otro caso).
  const next = { ...state, ...patch }
  if (next.missingTaskMode === 'keep') next.autoDeleteDays = null
  state = next
  return ok(structuredClone(state))
}
