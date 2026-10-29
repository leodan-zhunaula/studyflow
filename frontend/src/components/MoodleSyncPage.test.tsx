// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as moodleApi from '../api/moodle'
import type { MoodleStatus, SyncSummary } from '../api/moodle'
import type { Subject, Task } from '../types'
import { describeDetails, describeSummary } from '../utils/moodleSummary'
import { err, ok } from '../utils/result'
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

const REAL: MoodleStatus = { configured: true, mode: 'real', problem: null }
const summary = (overrides: Partial<SyncSummary> = {}): SyncSummary => ({
  processed: 0,
  created: 0,
  skipped: 0,
  incomplete: 0,
  subjectsCreated: 0,
  ...overrides,
})

function renderPage(tasks: Task[] = [], status: MoodleStatus = REAL) {
  vi.spyOn(moodleApi, 'getMoodleStatus').mockResolvedValue(ok(status))
  const onSynced = vi.fn(async () => undefined)
  render(
    <MoodleSyncPage tasks={tasks} subjects={subjects} onSynced={onSynced} onToggle={vi.fn()} onEdit={vi.fn()} onDelete={vi.fn()} onOpen={vi.fn()} />,
  )
  return { onSynced }
}

const syncButton = () => screen.getByRole('button', { name: /sincronizar ahora|sincronizando/i }) as HTMLButtonElement

describe('describeSummary / describeDetails', () => {
  it('sin tareas nuevas avisa de que no hay nada por realizar', () => {
    expect(describeSummary(summary({ processed: 41, skipped: 41 }))).toBe('No hay tareas nuevas ni actividades por realizar.')
  })

  it('con tareas nuevas las cuenta en singular y plural', () => {
    expect(describeSummary(summary({ created: 1 }))).toBe('1 tarea nueva importada.')
    expect(describeSummary(summary({ created: 4 }))).toBe('4 tareas nuevas importadas.')
  })

  it('el detalle cuenta los eventos procesados y solo menciona lo que ocurrió', () => {
    expect(describeDetails(summary({ processed: 1 }))).toBe('1 evento procesado')
    expect(describeDetails(summary({ processed: 41, created: 3, skipped: 38, subjectsCreated: 2, incomplete: 5 }))).toBe(
      '41 eventos procesados · 38 ya existían · 2 materias creadas · 5 sin fecha o sin descripción',
    )
  })
})

describe('MoodleSyncPage', () => {
  it('al sincronizar con tareas nuevas muestra el resumen y recarga los datos', async () => {
    const { onSynced } = renderPage()
    vi.spyOn(moodleApi, 'syncMoodle').mockResolvedValue(ok(summary({ processed: 5, created: 2, skipped: 3, subjectsCreated: 1 })))

    await userEvent.click(syncButton())

    const status = await screen.findByRole('status')
    expect(status.textContent).toMatch(/2 tareas nuevas importadas/)
    expect(status.textContent).toMatch(/5 eventos procesados/)
    expect(onSynced).toHaveBeenCalledTimes(1)
  })

  it('si no hay tareas nuevas muestra el mensaje y no recarga', async () => {
    const { onSynced } = renderPage()
    vi.spyOn(moodleApi, 'syncMoodle').mockResolvedValue(ok(summary({ processed: 4, skipped: 4 })))

    await userEvent.click(syncButton())

    expect((await screen.findByRole('status')).textContent).toMatch(/no hay tareas nuevas/i)
    expect(onSynced).not.toHaveBeenCalled()
  })

  it('mientras sincroniza deshabilita el botón y lo indica', async () => {
    renderPage()
    let finish: (value: Awaited<ReturnType<typeof moodleApi.syncMoodle>>) => void = () => undefined
    vi.spyOn(moodleApi, 'syncMoodle').mockReturnValue(new Promise((resolve) => (finish = resolve)))

    await userEvent.click(syncButton())

    expect(syncButton().disabled).toBe(true)
    expect(syncButton().textContent).toMatch(/sincronizando/i)
    finish(ok(summary()))
    expect((await screen.findByRole('status')).textContent).toMatch(/no hay tareas nuevas/i)
    expect(syncButton().disabled).toBe(false)
  })

  it('si la API falla muestra el error en una alerta', async () => {
    renderPage()
    vi.spyOn(moodleApi, 'syncMoodle').mockResolvedValue(err({ status: 504, message: 'Moodle tardó demasiado en responder.' }))

    await userEvent.click(syncButton())

    expect((await screen.findByRole('alert')).textContent).toMatch(/tardó demasiado/i)
  })

  it('si el backend no está configurado deshabilita el botón y explica qué hacer', async () => {
    renderPage([], { configured: false, mode: null, problem: null })

    expect((await screen.findByRole('status')).textContent).toMatch(/MOODLE_ICAL_URL/)
    expect(syncButton().disabled).toBe(true)
  })

  it('si la URL configurada no está permitida muestra el motivo y deshabilita el botón', async () => {
    renderPage([], { configured: true, mode: null, problem: 'La URL de Moodle configurada no es válida o no está permitida (debe ser https).' })

    expect((await screen.findByRole('alert')).textContent).toMatch(/debe ser https/)
    expect(syncButton().disabled).toBe(true)
  })

  it('distingue los datos de ejemplo del calendario real', async () => {
    renderPage([], { configured: true, mode: 'sample', problem: null })
    expect(await screen.findByText('Datos de ejemplo')).toBeTruthy()
    expect(screen.queryByText('Calendario real')).toBeNull()
    cleanup()

    renderPage()
    expect(await screen.findByText('Calendario real')).toBeTruthy()
    expect(screen.queryByText('Datos de ejemplo')).toBeNull()
  })

  it('lista solo las tareas importadas de Moodle', async () => {
    const manual: Task = { ...imported, id: 't2', title: 'Tarea manual', source: 'manual' }
    renderPage([imported, manual])

    expect(await screen.findByText('Entrega: Diagrama E-R')).toBeTruthy()
    expect(screen.queryByText('Tarea manual')).toBeNull()
  })
})
