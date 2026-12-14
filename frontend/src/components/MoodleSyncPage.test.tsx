// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as moodleApi from '../api/moodle'
import * as tasksApi from '../api/tasks'
import type { MoodleStatus, SyncSummary } from '../api/moodle'
import type { ArchivedTask, Subject, Task } from '../types'
import { describeDeadline } from '../utils/archive'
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
  dueTime: null,
  completed: false,
  source: 'moodle',
  linkedToMoodle: true,
  moodleUpdatedAt: null,
  externalUrl: null,
  createdAt: '2026-10-28T10:00:00.000Z',
  updatedAt: '2026-10-28T10:00:00.000Z',
}

const REAL: MoodleStatus = { configured: true, mode: 'real', problem: null }
const summary = (overrides: Partial<SyncSummary> = {}): SyncSummary => ({
  processed: 0,
  created: 0,
  updated: 0,
  skipped: 0,
  dismissed: 0,
  archived: 0,
  restored: 0,
  incomplete: 0,
  subjectsCreated: 0,
  review: { missing: 0, duplicate: 0, changed: 0, subject: 0, returned: 0 },
  duplicatesDiscarded: 0,
  ...overrides,
})

const archivedTask = (overrides: Partial<ArchivedTask> = {}): ArchivedTask => ({
  ...imported,
  id: 'a1',
  title: 'Foro cerrado',
  archivedAt: '2026-11-01T12:00:00.000Z',
  deletableAt: '2026-11-03T12:00:00.000Z',
  readyToDelete: false,
  ...overrides,
})

function renderPage(tasks: Task[] = [], status: MoodleStatus = REAL, archived: ArchivedTask[] = []) {
  vi.spyOn(moodleApi, 'getMoodleStatus').mockResolvedValue(ok(status))
  vi.spyOn(tasksApi, 'getArchivedTasks').mockResolvedValue(ok(archived))
  const onSynced = vi.fn(async () => undefined)
  const onSyncAttempted = vi.fn(async () => undefined)
  render(
    <MoodleSyncPage
      tasks={tasks}
      subjects={subjects}
      onSynced={onSynced}
      onSyncAttempted={onSyncAttempted}
      onToggle={vi.fn()}
      onEdit={vi.fn()}
      onDelete={vi.fn()}
      onOpen={vi.fn()}
    />,
  )
  return { onSynced, onSyncAttempted }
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

  it('menciona actualizadas, archivadas y recuperadas solo si las hay', () => {
    expect(describeSummary(summary({ updated: 2, archived: 1 }))).toBe('2 actualizadas · 1 archivada.')
    expect(describeSummary(summary({ created: 1, restored: 2 }))).toBe('1 tarea nueva importada · 2 recuperadas del archivo.')
  })

  it('el detalle cuenta los eventos procesados y solo menciona lo que ocurrió', () => {
    expect(describeDetails(summary({ processed: 1 }))).toBe('1 evento procesado')
    expect(
      describeDetails(summary({ processed: 41, created: 3, skipped: 37, dismissed: 1, subjectsCreated: 2, incomplete: 5 })),
    ).toBe('41 eventos procesados · 37 sin cambios · 1 ignorada porque la borraste · 2 materias creadas · 5 sin fecha o sin descripción')
  })
})

describe('describeDeadline', () => {
  const task = archivedTask()
  it('cuenta los días que quedan, redondeando hacia arriba', () => {
    expect(describeDeadline(task, new Date('2026-11-01T12:00:00.000Z'))).toBe('Quedan 2 días de revisión')
    expect(describeDeadline(task, new Date('2026-11-02T11:00:00.000Z'))).toBe('Quedan 2 días de revisión')
    expect(describeDeadline(task, new Date('2026-11-03T11:59:59.999Z'))).toBe('Queda 1 día de revisión')
  })
  it('cuando el backend dice que ya pasó el plazo, está lista para borrar', () => {
    expect(describeDeadline({ ...task, readyToDelete: true }, new Date('2026-11-03T12:00:00.000Z'))).toBe('Lista para borrar')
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

  it('tras cada intento (bien o mal) pide refrescar el estado de la conexión (auditoría A-07)', async () => {
    const { onSyncAttempted } = renderPage()
    vi.spyOn(moodleApi, 'syncMoodle')
      .mockResolvedValueOnce(ok(summary({ processed: 4, skipped: 4 })))
      .mockResolvedValueOnce(err({ status: 504, message: 'Moodle tardó demasiado.' }))

    await userEvent.click(syncButton())
    await screen.findByRole('status')
    expect(onSyncAttempted).toHaveBeenCalledTimes(1)

    await userEvent.click(syncButton())
    await screen.findByText(/tardó demasiado/)
    expect(onSyncAttempted).toHaveBeenCalledTimes(2)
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

  it('si solo hubo cambios en el archivo también recarga', async () => {
    const { onSynced } = renderPage()
    vi.spyOn(moodleApi, 'syncMoodle').mockResolvedValue(ok(summary({ processed: 4, skipped: 3, archived: 1 })))
    await userEvent.click(syncButton())
    expect((await screen.findByRole('status')).textContent).toMatch(/1 archivada/)
    expect(onSynced).toHaveBeenCalledTimes(1)
  })

  it('muestra las archivadas con su plazo; Borrar se habilita solo cuando está lista', async () => {
    renderPage([], REAL, [archivedTask(), archivedTask({ id: 'a2', title: 'Taller viejo', readyToDelete: true })])

    expect(await screen.findByText('Archivadas (2)')).toBeTruthy()
    expect(screen.getByText('Lista para borrar')).toBeTruthy()
    expect((screen.getByRole('button', { name: 'Borrar Foro cerrado' }) as HTMLButtonElement).disabled).toBe(true)
    expect((screen.getByRole('button', { name: 'Borrar Taller viejo' }) as HTMLButtonElement).disabled).toBe(false)
  })

  it('Confirmar llama a la API, quita la tarea del archivo y recarga las tareas', async () => {
    const { onSynced } = renderPage([], REAL, [archivedTask()])
    const confirm = vi.spyOn(tasksApi, 'confirmTask').mockResolvedValue(ok({ ...imported, id: 'a1' }))

    await userEvent.click(await screen.findByRole('button', { name: 'Confirmar Foro cerrado' }))

    expect(confirm).toHaveBeenCalledWith('a1')
    expect(await screen.findByText('Archivadas (0)')).toBeTruthy()
    expect(onSynced).toHaveBeenCalledTimes(1)
  })

  it('Borrar una archivada pide confirmación y la quita', async () => {
    renderPage([], REAL, [archivedTask({ readyToDelete: true })])
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    const remove = vi.spyOn(tasksApi, 'deleteTask').mockResolvedValue(ok(undefined))

    await userEvent.click(await screen.findByRole('button', { name: 'Borrar Foro cerrado' }))

    expect(remove).toHaveBeenCalledWith('a1')
    expect(await screen.findByText('Archivadas (0)')).toBeTruthy()
  })

  it('si Confirmar falla muestra el error y la tarea sigue archivada', async () => {
    renderPage([], REAL, [archivedTask()])
    vi.spyOn(tasksApi, 'confirmTask').mockResolvedValue(err({ status: 409, message: 'La tarea no está archivada.' }))

    await userEvent.click(await screen.findByRole('button', { name: 'Confirmar Foro cerrado' }))

    expect((await screen.findByRole('alert')).textContent).toMatch(/no está archivada/)
    expect(screen.getByText('Archivadas (1)')).toBeTruthy()
  })

  it('lista solo las tareas importadas de Moodle', async () => {
    const manual: Task = { ...imported, id: 't2', title: 'Tarea manual', source: 'manual' }
    renderPage([imported, manual])

    expect(await screen.findByText('Entrega: Diagrama E-R')).toBeTruthy()
    expect(screen.queryByText('Tarea manual')).toBeNull()
  })
})
