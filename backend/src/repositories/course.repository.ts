// =============================================================================
// repositories/course.repository.ts — Reglas por curso de Moodle (en memoria)
// =============================================================================
// Una regla por (cuenta, código de curso, sin distinguir mayúsculas). Dice a
// qué materia van las tareas de ese curso o si la materia se vuelve a crear.
// -----------------------------------------------------------------------------

import type { CoursePolicy, MoodleCourse } from '../types/index.js'

export interface ICourseRepository {
  findAll(userId: string): Promise<MoodleCourse[]>
  find(userId: string, code: string): Promise<MoodleCourse | null>
  // Crea o reemplaza la regla de ese código.
  upsert(userId: string, rule: { code: string; subjectId: string | null; policy: CoursePolicy }): Promise<MoodleCourse>
  // Una materia se borró: las reglas que apuntaban a ella pasan a «Sin materia».
  clearSubject(userId: string, subjectId: string): Promise<void>
}

export class InMemoryCourseRepository implements ICourseRepository {
  private rules: Array<MoodleCourse & { userId: string; key: string }> = []

  private strip({ userId: _u, key: _k, ...rule }: MoodleCourse & { userId: string; key: string }): MoodleCourse {
    return rule
  }

  async findAll(userId: string): Promise<MoodleCourse[]> {
    return this.rules
      .filter((r) => r.userId === userId)
      .sort((a, b) => a.code.localeCompare(b.code))
      .map((r) => this.strip(r))
  }

  async find(userId: string, code: string): Promise<MoodleCourse | null> {
    const key = code.trim().toLowerCase()
    const found = this.rules.find((r) => r.userId === userId && r.key === key)
    return found ? this.strip(found) : null
  }

  async upsert(
    userId: string,
    rule: { code: string; subjectId: string | null; policy: CoursePolicy },
  ): Promise<MoodleCourse> {
    const key = rule.code.trim().toLowerCase()
    const index = this.rules.findIndex((r) => r.userId === userId && r.key === key)
    const stored = { userId, key, code: rule.code.trim(), subjectId: rule.subjectId, policy: rule.policy }
    if (index === -1) this.rules.push(stored)
    else this.rules[index] = stored
    return this.strip(stored)
  }

  async clearSubject(userId: string, subjectId: string): Promise<void> {
    for (const rule of this.rules) if (rule.userId === userId && rule.subjectId === subjectId) rule.subjectId = null
  }
}
