// =============================================================================
// services/subject.service.ts — Lógica de Negocio (Materias)
// =============================================================================
// La capa de servicio contiene las REGLAS DE NEGOCIO.
// Fíjate en que aquí NO usamos `req` ni `res` de Express. Un servicio no sabe
// si fue llamado por una API HTTP, por un script de consola o por una prueba unitaria.
// Solo recibe datos puros de TypeScript, ejecuta lógica y devuelve datos o lanza errores.
// -----------------------------------------------------------------------------

import type { ISubjectRepository } from '../repositories/subject.repository.js'
import type { Subject } from '../types/index.js'
import { NotFoundError } from '../errors/AppError.js'

export class SubjectService {
  // Inyección de dependencias: el servicio recibe el repositorio por su constructor.
  // No crea el repositorio él mismo con `new`. Esto permite sustituir el repositorio
  // fácilmente al hacer pruebas automatizadas con un mock.
  constructor(private subjectRepository: ISubjectRepository) {}

  async getAllSubjects(): Promise<Subject[]> {
    return this.subjectRepository.findAll()
  }

  async getSubjectById(id: string): Promise<Subject> {
    const subject = await this.subjectRepository.findById(id)
    if (!subject) {
      throw new NotFoundError(`No existe una materia con el id: '${id}'`)
    }
    return subject
  }
}
