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

  // GET /api/moodle/status -> MoodleConnection (+ mode, problem en dev)
  status = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      res.status(200).json(await this.moodleService.status(req.userId))
    } catch (error) {
      next(error)
    }
  }

  // GET /api/moodle/connection -> MoodleConnection (solo estado y dominio, nunca la URL)
  getConnection = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      res.status(200).json(await this.moodleService.getConnection(req.userId))
    } catch (error) {
      next(error)
    }
  }

  // PUT /api/moodle/connection -> guarda o cambia la URL cifrada tras validarla
  setConnection = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      sendResult(res, await this.moodleService.setConnection(req.body, req.userId))
    } catch (error) {
      next(error)
    }
  }

  // POST /api/moodle/connection/test -> prueba una URL o la guardada
  testConnection = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const hasBody = req.body !== undefined && Object.keys(req.body).length > 0
      sendResult(res, await this.moodleService.testConnection(hasBody ? req.body : undefined, req.userId))
    } catch (error) {
      next(error)
    }
  }

  // DELETE /api/moodle/connection -> desconecta la URL (conserva las tareas importadas)
  deleteConnection = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      sendResult(res, await this.moodleService.deleteConnection(req.userId), 204)
    } catch (error) {
      next(error)
    }
  }

  // POST /api/moodle/sync -> SyncSummary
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
