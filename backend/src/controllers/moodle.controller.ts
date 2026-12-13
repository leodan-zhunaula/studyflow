// =============================================================================
// controllers/moodle.controller.ts — Controlador HTTP (Moodle)
// =============================================================================
// Dos endpoints. Ninguno devuelve la URL del calendario: contiene el token.
// -----------------------------------------------------------------------------

import type { Request, Response, NextFunction } from 'express'
import type { MoodleSyncService } from '../services/moodle.service.js'
import { sendResult } from './sendResult.js'

export class MoodleController {
  constructor(private moodleService: MoodleSyncService) {}

  // GET /api/moodle/status -> { configured, mode: 'sample' | 'real' | null, problem }
  status = (_req: Request, res: Response): void => {
    res.status(200).json(this.moodleService.status())
  }

  // POST /api/moodle/sync -> { processed, created, updated, skipped, dismissed,
  //                            archived, restored, incomplete, subjectsCreated }
  // Es POST porque CAMBIA datos (crea, actualiza y archiva tareas); un GET no
  // debería tener efectos.
  sync = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      sendResult(res, await this.moodleService.sync(req.userId))
    } catch (error) {
      next(error)
    }
  }
}
