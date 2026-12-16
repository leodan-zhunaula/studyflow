// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { SettingsContext } from '../../settings/SettingsContext'
import { DEFAULT_SETTINGS } from '../../settings/types'
import type { Subject, Task } from '../../types'
import { ok } from '../../utils/result'
import { HomePage } from './HomePage'

afterEach(cleanup)

const subjects: Subject[] = [{ id: 'redes', name: 'Redes', color: 'blue' }]
const task = (id: string, over: Partial<Task> = {}): Task => ({
  id, title: `Tarea ${id}`, description: '', subjectId: 'redes', priority: 'medium', dueDate: '2026-12-20', dueTime: null,
  completed: false, source: 'manual', linkedToMoodle: false, moodleUpdatedAt: null, externalUrl: null, createdAt: '', updatedAt: '',
  ...over,
})

function setup(subjectsToReview: number, tasks: Task[] = [task('a'), task('b', { completed: true })]) {
  const onReviewSubjects = vi.fn()
  render(
    <SettingsContext.Provider value={{ settings: DEFAULT_SETTINGS, loading: false, error: '', update: async () => ok(DEFAULT_SETTINGS) }}>
      <HomePage
        tasks={tasks}
        subjects={subjects}
        today="2026-12-16"
        nowTime="10:00"
        onToggle={vi.fn()}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
        onOpen={vi.fn()}
        onSeeAll={vi.fn()}
        onAsk={vi.fn()}
        subjectsToReview={subjectsToReview}
        onReviewSubjects={onReviewSubjects}
      />
    </SettingsContext.Provider>,
  )
  return { onReviewSubjects }
}

describe('HomePage — aviso de materias por revisar (v0.5, punto 7)', () => {
  it('con 2 materias por revisar lo dice y lleva a Revisión › Materias', async () => {
    const { onReviewSubjects } = setup(2)
    expect(screen.getByText('2 materias de Moodle esperan revisión')).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: 'Revisar materias' }))
    expect(onReviewSubjects).toHaveBeenCalled()
  })

  it('con una sola, el texto va en singular', () => {
    setup(1)
    expect(screen.getByText('1 materia de Moodle espera revisión')).toBeTruthy()
  })

  it('sin materias por revisar no se muestra nada', () => {
    setup(0)
    expect(screen.queryByText(/esperan revisión|espera revisión/)).toBeNull()
    expect(screen.queryByRole('button', { name: 'Revisar materias' })).toBeNull()
  })

  it('la métrica de completadas se llama «Completado · histórico»', () => {
    setup(0)
    expect(screen.getByText('Completado · histórico')).toBeTruthy()
    expect(screen.getByText('50 % (1/2)')).toBeTruthy()
  })
})
