// =============================================================================
// repositories/subject.repository.ts — Capa de Acceso a Datos (Materias/Etiquetas)
// =============================================================================

import type { Subject } from '../types/index.js'

export interface ISubjectRepository {
  findAll(): Promise<Subject[]>
  findById(id: string): Promise<Subject | null>
  create(subject: Subject): Promise<Subject>
  update(id: string, updates: Partial<Subject>): Promise<Subject | null>
  delete(id: string): Promise<boolean>
}

export class InMemorySubjectRepository implements ISubjectRepository {
  // Datos semilla (iniciales) en memoria RAM
  private subjects: Subject[] = [
    { id: 'web', name: 'Desarrollo Web', color: 'blue' },
    { id: 'bd', name: 'Bases de Datos', color: 'emerald' },
    { id: 'ing', name: 'Ingeniería de Software', color: 'indigo' },
  ]

  async findAll(): Promise<Subject[]> {
    return [...this.subjects]
  }

  async findById(id: string): Promise<Subject | null> {
    const subject = this.subjects.find((s) => s.id === id)
    return subject ? { ...subject } : null
  }

  async create(subject: Subject): Promise<Subject> {
    this.subjects.push(subject)
    return { ...subject }
  }

  async update(id: string, updates: Partial<Subject>): Promise<Subject | null> {
    const index = this.subjects.findIndex((s) => s.id === id)
    if (index === -1) return null

    const updated: Subject = {
      ...this.subjects[index],
      ...updates,
    }
    this.subjects[index] = updated
    return { ...updated }
  }

  async delete(id: string): Promise<boolean> {
    const initialLength = this.subjects.length
    this.subjects = this.subjects.filter((s) => s.id !== id)
    return this.subjects.length < initialLength
  }
}
