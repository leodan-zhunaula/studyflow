// =============================================================================
// controllers/settings.controller.ts — Controlador HTTP (Ajustes)
// =============================================================================

import type { NextFunction, Request, Response } from 'express'
import type { SettingsService } from '../services/settings.service.js'
import { sendResult } from './sendResult.js'

export class SettingsController {
  constructor(private settingsService: SettingsService) {}

  get = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      sendResult(res, await this.settingsService.getSettings(req.userId))
    } catch (error) {
      next(error)
    }
  }

  update = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      sendResult(res, await this.settingsService.updateSettings(req.body, req.userId))
    } catch (error) {
      next(error)
    }
  }
}
