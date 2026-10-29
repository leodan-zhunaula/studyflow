// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as moodleApi from '../api/moodle'
import type { Subject, Task } from '../types'
import { err, ok } from '../utils/result'
import { describeSummary } from '../utils/moodleSummary'
import { MoodleSyncPage } from './MoodleSyncPage'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

const subjects: Subject[] = [{ id: 'bd', name: 'Bases de Datos', color: 'emerald' }]
const imported: Task = {
  id: 't1',
  title: 'Entrega: Diagrama E-R',
  description: '',
  subjectId: 'bd',
  priority: 'medium',
  dueDate: '2026-11-05',
  completed: false,
  source: 'moodle',
  createdAt: '2026-10-28T10:00:00.000Z',
  updatedAt: '2026-10-28T10:00:00.000Z',
}

function renderPage(tasks: Task[] = []) {
  const onSynced = vi.fn(async () => undefined)
  render(
    <MoodleSyncPage tasks={tasks} subjects={subjects} onSynced={onSynced} onToggle={vi.fn()} onEdit={vi.fn()} onDelete={vi.fn()} />,
  )
  return { onSynced }
}

const syncButton = () => screen.getByRole('button', { name: /sincronizar ahora/i })

describe('describeSummary', () => {
  it('sin tareas nuevas avisa de que no hay nada por realizar', () => {
    expect(describeSummary({ created: 0, skipped: 3, subjectsCreated: 0 })).toBe(
      'No hay tareas nuevas ni actividades por realizar.',
    )
  })

  it('con tareas nuevas las cuenta (singular y plural) y menciona extras', () => {
    expect(describeSummary({ created: 1, skipped: 0, subjectsCreated: 0 })).toBe('1 tarea nueva importada.')
    expect(describeSummary({ created: 4, skipped: 2, subjectsCreated: 2 })).toBe(
      '4 tareas nuevas importadas (2 ya existían, 2 materias creadas).',
    )
  })
})

describe('MoodleSyncPage', () => {
  it('al sincronizar con tareas nuevas muestra el resumen y recarga los datos', async () => {
    vi.spyOn(moodleApi, 'getMoodleStatus').mockResolvedValue(ok({ configured: true }))
    vi.spyOn(moodleApi, 'syncMoodle').mockResolvedValue(ok({ created: 2, skipped: 0, subjectsCreated: 1 }))
    const { onSynced } = renderPage()

    await userEvent.click(syncButton())

    expect((await screen.findByRole('status')).textContent).toMatch(/2 tareas nuevas importadas/)
    expect(onSynced).toHaveBeenCalledTimes(1)
  })

  it('si no hay tareas nuevas muestra el mensaje y no recarga', async () => {
    vi.spyOn(moodleApi, 'getMoodleStatus').mockResolvedValue(ok({ configured: true }))
    vi.spyOn(moodleApi, 'syncMoodle').mockResolvedValue(ok({ created: 0, skipped: 4, subjectsCreated: 0 }))
    const { onSynced } = renderPage()

    await userEvent.click(syncButton())

    expect((await screen.findByRole('status')).textContent).toMatch(/no hay tareas nuevas/i)
    expect(onSynced).not.toHaveBeenCalled()
  })

  it('si la API falla muestra el error en una alerta', async () => {
    vi.spyOn(moodleApi, 'getMoodleStatus').mockResolvedValue(ok({ configured: true }))
    vi.spyOn(moodleApi, 'syncMoodle').mockResolvedValue(err({ status: 502, message: 'No se pudo descargar el calendario.' }))
    renderPage()

    await userEvent.click(syncButton())

    expect((await screen.findByRole('alert')).textContent).toMatch(/no se pudo descargar/i)
  })

  it('si el backend no está configurado deshabilita el botón y explica qué hacer', async () => {
    vi.spyOn(moodleApi, 'getMoodleStatus').mockResolvedValue(ok({ configured: false }))
    renderPage()

    expect((await screen.findByRole('status')).textContent).toMatch(/MOODLE_ICAL_URL/)
    expect((syncButton() as HTMLButtonElement).disabled).toBe(true)
  })

  it('lista solo las tareas importadas de Moodle', async () => {
    vi.spyOn(moodleApi, 'getMoodleStatus').mockResolvedValue(ok({ configured: true }))
    const manual: Task = { ...imported, id: 't2', title: 'Tarea manual', source: 'manual' }
    renderPage([imported, manual])

    expect(await screen.findByText('Entrega: Diagrama E-R')).toBeTruthy()
    expect(screen.queryByText('Tarea manual')).toBeNull()
  })
})
