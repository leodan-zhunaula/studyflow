// =============================================================================
// services/subject.service.ts — Lógica de Negocio (Materias / Etiquetas)
// =============================================================================

import { randomUUID } from 'node:crypto'
import type { ISubjectRepository } from '../repositories/subject.repository.js'
import type { CreateSubjectDTO, Subject, UpdateSubjectDTO } from '../types/index.js'
import { NotFoundError, ValidationError } from '../errors/AppError.js'

export class SubjectService {
  constructor(private subjectRepository: ISubjectRepository) {}

  async getAllSubjects(): Promise<Subject[]> {
    return this.subjectRepository.findAll()
  }

  async getSubjectById(id: string): Promise<Subject> {
    const subject = await this.subjectRepository.findById(id)
    if (!subject) {
      throw new NotFoundError(`No existe una materia/etiqueta con el id: '${id}'`)
    }
    return subject
  }

  async createSubject(dto: CreateSubjectDTO): Promise<Subject> {
    const trimmedName = dto.name?.trim()
    if (!trimmedName) {
      throw new ValidationError('El nombre de la materia o etiqueta es obligatorio.')
    }

    const defaultColors = [
      'bg-blue-500/20 text-blue-300 border-blue-500/30',
      'bg-cyan-500/20 text-cyan-300 border-cyan-500/30',
      'bg-indigo-500/20 text-indigo-300 border-indigo-500/30',
      'bg-emerald-500/20 text-emerald-300 border-emerald-500/30',
      'bg-purple-500/20 text-purple-300 border-purple-500/30',
      'bg-rose-500/20 text-rose-300 border-rose-500/30',
    ]

    const newSubject: Subject = {
      id: randomUUID().slice(0, 8),
      name: trimmedName,
      color: dto.color?.trim() || defaultColors[Math.floor(Math.random() * defaultColors.length)],
    }

    return this.subjectRepository.create(newSubject)
  }

  async updateSubject(id: string, dto: UpdateSubjectDTO): Promise<Subject> {
    const existing = await this.getSubjectById(id)
    const updates: Partial<Subject> = {}

    if (dto.name !== undefined) {
      const trimmed = dto.name.trim()
      if (!trimmed) {
        throw new ValidationError('El nombre no puede quedar vacío.')
      }
      updates.name = trimmed
    }

    if (dto.color !== undefined) {
      updates.color = dto.color.trim()
    }

    const updated = await this.subjectRepository.update(id, updates)
    if (!updated) {
      throw new NotFoundError(`No se pudo actualizar la materia con id '${id}'`)
    }
    return updated
  }

  async deleteSubject(id: string): Promise<void> {
    const deleted = await this.subjectRepository.delete(id)
    if (!deleted) {
      throw new NotFoundError(`No se encontró la materia con id '${id}'`)
    }
  }
}
