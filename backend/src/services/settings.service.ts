// =============================================================================
// services/settings.service.ts — Lógica de negocio y validación de Ajustes
// =============================================================================

import { DEFAULT_ACCOUNT_ID } from '../config/env.js'
import { type AppError, ValidationError } from '../errors/AppError.js'
import type { ISettingsRepository } from '../repositories/settings.repository.js'
import { err, ok, type Result } from '../shared/result.js'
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

function isValidTimeZone(tz: string): boolean {
  if (!tz.trim()) return false
  try {
    Intl.DateTimeFormat(undefined, { timeZone: tz })
    return true
  } catch {
    return false
  }
}

function validateReminderDelivery(raw: unknown): Result<ReminderDelivery, ValidationError> {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return err(new ValidationError("El campo 'reminderDelivery' debe ser un objeto.", 'reminderDelivery'))
  }
  const obj = raw as Record<string, unknown>
  if (obj.mode === 'fixedTime') {
    if (typeof obj.time !== 'string' || !TIME_FORMAT.test(obj.time)) {
      return err(new ValidationError("La hora de entrega ('time') debe tener formato HH:MM (00:00 a 23:59).", 'reminderDelivery'))
    }
    return ok({ mode: 'fixedTime', time: obj.time })
  }
  if (obj.mode === 'window') {
    if (typeof obj.from !== 'string' || !TIME_FORMAT.test(obj.from)) {
      return err(new ValidationError("La hora inicial ('from') debe tener formato HH:MM (00:00 a 23:59).", 'reminderDelivery'))
    }
    if (typeof obj.to !== 'string' || !TIME_FORMAT.test(obj.to)) {
      return err(new ValidationError("La hora final ('to') debe tener formato HH:MM (00:00 a 23:59).", 'reminderDelivery'))
    }
    if (obj.from >= obj.to) {
      return err(new ValidationError("En la ventana de entrega, 'from' debe ser anterior a 'to'.", 'reminderDelivery'))
    }
    return ok({ mode: 'window', from: obj.from, to: obj.to })
  }
  return err(new ValidationError("El modo de entrega debe ser 'fixedTime' o 'window'.", 'reminderDelivery'))
}

function validateSettingsUpdate(dto: unknown): Result<UpdateSettingsDTO, ValidationError> {
  if (typeof dto !== 'object' || dto === null || Array.isArray(dto)) {
    return err(new ValidationError('El cuerpo de la solicitud debe ser un objeto JSON.'))
  }

  const body = dto as Record<string, unknown>
  const updates: UpdateSettingsDTO = {}

  for (const boolField of ['syncOnOpen', 'autoPriority', 'overdueDailyAlert', 'syncAlerts'] as const) {
    if (body[boolField] !== undefined) {
      if (typeof body[boolField] !== 'boolean') {
        return err(new ValidationError(`El campo '${boolField}' debe ser booleano.`, boolField))
      }
      updates[boolField] = body[boolField]
    }
  }

  if (body.missingTaskMode !== undefined) {
    if (!VALID_MISSING_TASK_MODES.includes(body.missingTaskMode as MissingTaskMode)) {
      return err(
        new ValidationError(
          `El campo 'missingTaskMode' debe ser uno de: ${VALID_MISSING_TASK_MODES.join(', ')}.`,
          'missingTaskMode',
        ),
      )
    }
    updates.missingTaskMode = body.missingTaskMode as MissingTaskMode
  }

  if (body.autoDeleteDays !== undefined) {
    if (body.autoDeleteDays !== null) {
      if (typeof body.autoDeleteDays !== 'number' || !Number.isInteger(body.autoDeleteDays)) {
        return err(new ValidationError("El campo 'autoDeleteDays' debe ser un número entero o null.", 'autoDeleteDays'))
      }
      if (body.autoDeleteDays < MIN_AUTO_DELETE_DAYS) {
        return err(
          new ValidationError(
            `Los días de borrado automático deben ser al menos ${MIN_AUTO_DELETE_DAYS}.`,
            'autoDeleteDays',
          ),
        )
      }
    }
    updates.autoDeleteDays = body.autoDeleteDays
  }

  if (body.defaultPriority !== undefined) {
    if (!VALID_PRIORITIES.includes(body.defaultPriority as Priority)) {
      return err(
        new ValidationError(
          `Prioridad inválida. Debe ser una de: ${VALID_PRIORITIES.join(', ')}.`,
          'defaultPriority',
        ),
      )
    }
    updates.defaultPriority = body.defaultPriority as Priority
  }

  if (body.timeFormat !== undefined) {
    if (!VALID_TIME_FORMATS.includes(body.timeFormat as TimeFormat)) {
      return err(
        new ValidationError(
          `El formato de hora debe ser uno de: ${VALID_TIME_FORMATS.join(', ')}.`,
          'timeFormat',
        ),
      )
    }
    updates.timeFormat = body.timeFormat as TimeFormat
  }

  if (body.timezone !== undefined) {
    if (typeof body.timezone !== 'string' || !isValidTimeZone(body.timezone)) {
      return err(new ValidationError('La zona horaria IANA no es válida.', 'timezone'))
    }
    updates.timezone = body.timezone.trim()
  }

  if (body.weekStartsOn !== undefined) {
    if (!VALID_WEEK_STARTS_ON.includes(body.weekStartsOn as WeekStartsOn)) {
      return err(
        new ValidationError(
          `El inicio de semana debe ser uno de: ${VALID_WEEK_STARTS_ON.join(', ')}.`,
          'weekStartsOn',
        ),
      )
    }
    updates.weekStartsOn = body.weekStartsOn as WeekStartsOn
  }

  if (body.university !== undefined) {
    if (typeof body.university !== 'string') {
      return err(new ValidationError("El campo 'university' debe ser texto.", 'university'))
    }
    updates.university = body.university.trim()
  }

  if (body.notificationChannel !== undefined) {
    if (!VALID_NOTIFICATION_CHANNELS.includes(body.notificationChannel as NotificationChannel)) {
      return err(
        new ValidationError(
          `El canal de notificaciones debe ser uno de: ${VALID_NOTIFICATION_CHANNELS.join(', ')}.`,
          'notificationChannel',
        ),
      )
    }
    updates.notificationChannel = body.notificationChannel as NotificationChannel
  }

  if (body.reminderOffsets !== undefined) {
    if (!Array.isArray(body.reminderOffsets) || body.reminderOffsets.length === 0) {
      return err(
        new ValidationError('Debes configurar al menos un recordatorio (en minutos).', 'reminderOffsets'),
      )
    }
    for (const offset of body.reminderOffsets) {
      if (typeof offset !== 'number' || !Number.isInteger(offset) || offset < 0) {
        return err(
          new ValidationError(
            'Cada antelación de recordatorio debe ser un número entero mayor o igual a 0.',
            'reminderOffsets',
          ),
        )
      }
    }
    updates.reminderOffsets = [...body.reminderOffsets]
  }

  if (body.reminderDelivery !== undefined) {
    const delivery = validateReminderDelivery(body.reminderDelivery)
    if (!delivery.ok) return delivery
    updates.reminderDelivery = delivery.value
  }

  return ok(updates)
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
