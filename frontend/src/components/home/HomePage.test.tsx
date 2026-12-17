// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { SettingsContext } from '../../settings/SettingsContext'
import { DEFAULT_SETTINGS } from '../../settings/types'
import type { Subject, Task } from '../../types'
import type { StatsState } from '../../hooks/useStats'
import { ok } from '../../utils/result'
import { HomePage } from './HomePage'

afterEach(cleanup)

const subjects: Subject[] = [{ id: 'redes', name: 'Redes', color: 'blue' }]
const task = (id: string, over: Partial<Task> = {}): Task => ({
  id, title: `Tarea ${id}`, description: '', subjectId: 'redes', priority: 'medium', dueDate: '2026-12-20', dueTime: null,
  completed: false, source: 'manual', linkedToMoodle: false, moodleUpdatedAt: null, externalUrl: null, createdAt: '', updatedAt: '',
  ...over,
})

const HISTORIC_OK: StatsState = { stats: { completedTotal: 3, open: 1 }, loading: false, error: '', reload: () => {} }

function setup(subjectsToReview: number, tasks: Task[] = [task('a'), task('b', { completed: true })], historic: StatsState = HISTORIC_OK) {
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
        historic={historic}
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
    expect(screen.getByText('75 % (3/4)')).toBeTruthy() // viene de GET /stats (CP-011), no de las 2 tareas que hay
  })
})

describe('HomePage — «Completado · histórico» (CP-011)', () => {
  it('éxito: el porcentaje sale de GET /stats, no de las tareas que hay', () => {
    // Hay 2 tareas (1 completada = 50 %), pero el histórico dice 3 completadas y 1 abierta = 75 %.
    setup(0)
    expect(screen.getByText('75 % (3/4)')).toBeTruthy()
    expect(screen.getByRole('progressbar', { name: 'Tareas completadas' }).getAttribute('aria-valuenow')).toBe('75')
  })

  it('sigue mostrando el histórico aunque ya no queden tareas completadas (borradas a las 24 h)', () => {
    setup(0, [task('a')], { stats: { completedTotal: 5, open: 1 }, loading: false, error: '', reload: () => {} })
    expect(screen.getByText('83 % (5/6)')).toBeTruthy()
  })

  it('vacío: sin nada que contar muestra 0 %', () => {
    setup(0, [], { stats: { completedTotal: 0, open: 0 }, loading: false, error: '', reload: () => {} })
    expect(screen.getByText('0 % (0/0)')).toBeTruthy()
  })

  it('cargando: muestra «—» y «Cargando…», sin barra', () => {
    setup(0, [task('a')], { stats: null, loading: true, error: '', reload: () => {} })
    expect(screen.getByRole('status').textContent).toBe('Cargando…')
    expect(screen.queryByRole('progressbar', { name: 'Tareas completadas' })).toBeNull()
  })

  it('error: lo dice junto a la tarjeta y «Reintentar» vuelve a pedirlo', async () => {
    const reload = vi.fn()
    setup(0, [task('a')], { stats: null, loading: false, error: 'No se pudo', reload })
    expect(screen.getByRole('alert').textContent).toMatch(/No se pudo cargar/)
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(reload).toHaveBeenCalled()
  })
})
