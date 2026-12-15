// =============================================================================
// services/settings.service.ts — Lógica de negocio y validación de Ajustes
// =============================================================================

import { DEFAULT_ACCOUNT_ID } from '../config/env.js'
import { type AppError, ValidationError } from '../errors/AppError.js'
import type { ISettingsRepository } from '../repositories/settings.repository.js'
import { err, ok, type Result } from '../shared/result.js'
import { parseWith } from '../schemas/common.js'
import { settingsUpdateSchema } from '../schemas/settings.schema.js'
import {
  VALID_MISSING_TASK_MODES,
  VALID_NOTIFICATION_CHANNELS,
  VALID_PRIORITIES,
  VALID_TIME_FORMATS,
  VALID_WEEK_STARTS_ON,
  type MissingTaskMode,
  type NotificationChannel,
  type Priority,
  type ReminderDelivery,
  type Settings,
  type TimeFormat,
  type UpdateSettingsDTO,
  type WeekStartsOn,
} from '../types/index.js'

type SettingsResult<T> = Promise<Result<T, AppError>>

const TIME_FORMAT = /^([01]\d|2[0-3]):[0-5]\d$/
const MIN_AUTO_DELETE_DAYS = 3


// La validación de forma y tipos vive en schemas/settings.schema.ts (Zod).
function validateSettingsUpdate(dto: unknown): Result<UpdateSettingsDTO, ValidationError> {
  return parseWith(settingsUpdateSchema, dto, { withField: true }) as Result<UpdateSettingsDTO, ValidationError>
}

export class SettingsService {
  constructor(private settingsRepository: ISettingsRepository) {}

  async getSettings(userId: string = DEFAULT_ACCOUNT_ID): SettingsResult<Settings> {
    return ok(await this.settingsRepository.getByUserId(userId))
  }

  async updateSettings(dto: UpdateSettingsDTO, userId: string = DEFAULT_ACCOUNT_ID): SettingsResult<Settings> {
    const validated = validateSettingsUpdate(dto)
    if (!validated.ok) return validated

    const current = await this.settingsRepository.getByUserId(userId)
    const updates = { ...validated.value }
    const nextMode = updates.missingTaskMode ?? current.missingTaskMode

    if (nextMode === 'keep') {
      // Contrato § 2.4: `autoDeleteDays` es `null` cuando el modo no es `autoDelete`.
      updates.autoDeleteDays = null
    } else {
      const nextDays = updates.autoDeleteDays !== undefined ? updates.autoDeleteDays : current.autoDeleteDays
      if (nextDays === null || nextDays < MIN_AUTO_DELETE_DAYS) {
        return err(
          new ValidationError(
            `Con el modo 'autoDelete', 'autoDeleteDays' es obligatorio y debe ser al menos ${MIN_AUTO_DELETE_DAYS}.`,
            'autoDeleteDays',
          ),
        )
      }
    }

    return ok(await this.settingsRepository.upsert(userId, updates))
  }
}
