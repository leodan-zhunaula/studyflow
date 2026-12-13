// =============================================================================
// repositories/settings.repository.ts — Repositorio de Ajustes (en memoria)
// =============================================================================

import { DEFAULT_SETTINGS, type Settings, type UpdateSettingsDTO } from '../types/index.js'

export interface ISettingsRepository {
  getByUserId(userId: string): Promise<Settings>
  upsert(userId: string, updates: UpdateSettingsDTO): Promise<Settings>
}

function cloneSettings(s: Settings): Settings {
  return {
    ...s,
    reminderOffsets: [...s.reminderOffsets],
    reminderDelivery: { ...s.reminderDelivery },
  }
}

export class InMemorySettingsRepository implements ISettingsRepository {
  private byUser = new Map<string, Settings>()

  async getByUserId(userId: string): Promise<Settings> {
    const existing = this.byUser.get(userId)
    if (existing) return cloneSettings(existing)
    const created = cloneSettings(DEFAULT_SETTINGS)
    this.byUser.set(userId, created)
    return cloneSettings(created)
  }

  async upsert(userId: string, updates: UpdateSettingsDTO): Promise<Settings> {
    const current = await this.getByUserId(userId)
    const next: Settings = cloneSettings({
      ...current,
      ...updates,
    })
    this.byUser.set(userId, next)
    return cloneSettings(next)
  }
}
