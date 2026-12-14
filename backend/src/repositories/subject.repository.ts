// =============================================================================
// repositories/subject.repository.ts — Capa de Acceso a Datos (Materias/Etiquetas)
// =============================================================================

import { DEFAULT_ACCOUNT_ID } from '../config/env.js'
import type { Subject } from '../types/index.js'

interface StoredSubject extends Subject {
  userId: string
}

function toSubject({ userId: _userId, ...subject }: StoredSubject): Subject {
  return { ...subject }
}

export interface ISubjectRepository {
  findAll(userId: string): Promise<Subject[]>
  findById(userId: string, id: string): Promise<Subject | null>
  create(userId: string, subject: Subject): Promise<Subject>
  update(userId: string, id: string, updates: Partial<Subject>): Promise<Subject | null>
  delete(userId: string, id: string): Promise<boolean>
}

export class InMemorySubjectRepository implements ISubjectRepository {
  // Datos semilla (iniciales) en memoria RAM, asignados a la cuenta por defecto.
  private subjects: StoredSubject[]

  constructor(defaultUserId: string = DEFAULT_ACCOUNT_ID) {
    this.subjects = [
      { id: 'web', userId: defaultUserId, name: 'Desarrollo Web', color: 'blue', moodleCourseCode: null },
      { id: 'bd', userId: defaultUserId, name: 'Bases de Datos', color: 'emerald', moodleCourseCode: null },
      { id: 'ing', userId: defaultUserId, name: 'Ingeniería de Software', color: 'indigo', moodleCourseCode: null },
    ]
  }

  async findAll(userId: string): Promise<Subject[]> {
    return this.subjects.filter((s) => s.userId === userId).map(toSubject)
  }

  async findById(userId: string, id: string): Promise<Subject | null> {
    const subject = this.subjects.find((s) => s.userId === userId && s.id === id)
    return subject ? toSubject(subject) : null
  }

  async create(userId: string, subject: Subject): Promise<Subject> {
    const stored: StoredSubject = { ...subject, userId }
    this.subjects.push(stored)
    return toSubject(stored)
  }

  async update(userId: string, id: string, updates: Partial<Subject>): Promise<Subject | null> {
    const index = this.subjects.findIndex((s) => s.userId === userId && s.id === id)
    if (index === -1) return null

    const updated: StoredSubject = {
      ...this.subjects[index],
      ...updates,
      userId: this.subjects[index].userId,
    }
    this.subjects[index] = updated
    return toSubject(updated)
  }

  async delete(userId: string, id: string): Promise<boolean> {
    const initialLength = this.subjects.length
    this.subjects = this.subjects.filter((s) => !(s.userId === userId && s.id === id))
    return this.subjects.length < initialLength
  }
}
