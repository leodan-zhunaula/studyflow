// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { MoodleConnection } from '../../settings/types'
import type { ArchivedTask, Task } from '../../types'
import { err, ok } from '../../utils/result'

vi.mock('../../api/review', () => ({ getReviewItems: vi.fn(), resolveReviewItem: vi.fn() }))
vi.mock('../../api/tasks', () => ({ getTask: vi.fn(), getArchivedTasks: vi.fn(), confirmTask: vi.fn(), deleteTask: vi.fn() }))
import { getReviewItems, resolveReviewItem } from '../../api/review'
import { confirmTask, getArchivedTasks, getTask } from '../../api/tasks'
import { MoodlePage, type MoodleView } from './MoodlePage'
import { connected, review, settings, subjects, task } from './testData'

beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(getArchivedTasks).mockResolvedValue(ok([]))
  vi.mocked(getTask).mockImplementation(async (id) => ok(task(id, { title: `Tarea ${id}` })))
})
afterEach(cleanup)

interface Opts {
  connection?: MoodleConnection | null
  view?: MoodleView
  tasks?: Task[]
  syncVersion?: number
  syncError?: string
  syncAnnouncement?: string
}

function setup(opts: Opts = {}) {
  const onDataChanged = vi.fn(async () => undefined)
  const onOpenSettings = vi.fn()
  function Harness({ syncVersion }: { syncVersion: number }) {
    const [view, setView] = useState<MoodleView>(opts.view ?? 'summary')
    return (
      <MoodlePage
        tasks={opts.tasks ?? []}
        subjects={subjects}
        connection={opts.connection === undefined ? connected : opts.connection}
        connectionError=""
        settings={settings}
        view={view}
        onChangeView={setView}
        syncVersion={syncVersion}
        syncError={opts.syncError ?? ''}
        syncAnnouncement={opts.syncAnnouncement ?? ''}
        onDataChanged={onDataChanged}
        onOpenSettings={onOpenSettings}
      />
    )
  }
  const view = render(<Harness syncVersion={opts.syncVersion ?? 0} />)
  return { onDataChanged, onOpenSettings, rerender: (syncVersion: number) => view.rerender(<Harness syncVersion={syncVersion} />) }
}

const missingItems = [review('a', { taskId: 'x1' }), review('b', { taskId: 'x2' })]

describe('MoodlePage — navegación', () => {
  it('abre en Resumen; el contador de Revisión sale de la conexión', () => {
    vi.mocked(getReviewItems).mockResolvedValue(ok([]))
    setup()
    expect(screen.getByRole('button', { name: /^Resumen/ }).getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByRole('button', { name: /Revisión · 5/ })).toBeTruthy()
  })

  it('«Revisar» en el Resumen abre la pestaña de ese tipo', async () => {
    vi.mocked(getReviewItems).mockResolvedValue(ok([review('c', { type: 'changed', taskId: 'x1', changes: [] })]))
    setup()
    await userEvent.click(screen.getByRole('button', { name: 'Revisar Cambió en Moodle' }))
    expect(screen.getByRole('tab', { name: /cambió en moodle/i }).getAttribute('aria-selected')).toBe('true')
  })

  it('sin configurar, «Revisión» está desactivada y se ve el Resumen de «sin conectar»', () => {
    vi.mocked(getReviewItems).mockResolvedValue(ok([]))
    setup({ connection: { ...connected, configured: false, domain: null, lastSyncSummary: null, lastSyncAt: null, reviewCount: 0, reviewCounts: { missing: 0, duplicate: 0, changed: 0, subject: 0 } }, view: 'review' })
    expect((screen.getByRole('button', { name: /Revisión/ }) as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByRole('heading', { name: 'Conecta tu calendario de Moodle' })).toBeTruthy()
  })

  it('mientras llega la conexión muestra «Cargando»', () => {
    vi.mocked(getReviewItems).mockResolvedValue(ok([]))
    setup({ connection: null })
    expect(screen.getByRole('status').textContent).toMatch(/cargando/i)
  })

  it('un error de sincronización se muestra con role=alert', () => {
    vi.mocked(getReviewItems).mockResolvedValue(ok([]))
    setup({ syncError: 'Moodle no respondió (502).' })
    expect(screen.getByRole('alert').textContent).toBe('Moodle no respondió (502).')
  })
})

describe('MoodlePage — resolver avisos de verdad (contra la API simulada con fetch)', () => {
  it('las tareas ocultas por «ya no está» se piden con GET /tasks/:id y se pintan', async () => {
    vi.mocked(getReviewItems).mockResolvedValue(ok(missingItems))
    setup({ view: 'review' })
    expect(await screen.findByRole('heading', { name: 'Tarea x1' })).toBeTruthy()
    expect(vi.mocked(getTask).mock.calls.map((c) => c[0]).sort()).toEqual(['x1', 'x2'])
  })

  it('«Conservar»: llama a la API, quita la tarjeta, recarga y anuncia el resultado', async () => {
    vi.mocked(getReviewItems).mockResolvedValue(ok(missingItems))
    vi.mocked(resolveReviewItem).mockResolvedValue(ok({ resolved: missingItems[0], task: task('x1') }))
    const { onDataChanged } = setup({ view: 'review' })
    await userEvent.click(await screen.findByRole('button', { name: /conservar tarea x1/i }))
    expect(vi.mocked(resolveReviewItem)).toHaveBeenCalledWith('a', { action: 'keep' })
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Tarea x1' })).toBeNull())
    expect(screen.getByRole('heading', { name: 'Tarea x2' })).toBeTruthy()
    expect(onDataChanged).toHaveBeenCalledTimes(1)
    expect(screen.getAllByRole('status').map((e) => e.textContent).join(' ')).toContain('Conservaste «Tarea x1»')
  })

  it('un 409 («ya resuelto en otro sitio») muestra el error y quita la tarjeta', async () => {
    vi.mocked(getReviewItems).mockResolvedValue(ok(missingItems))
    vi.mocked(resolveReviewItem).mockResolvedValue(err({ status: 409, message: 'Ese aviso ya está resuelto.' }))
    setup({ view: 'review' })
    await userEvent.click(await screen.findByRole('button', { name: /conservar tarea x1/i }))
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Tarea x1' })).toBeNull())
  })

  it('al resolver el último aviso aparece «Todo revisado»', async () => {
    vi.mocked(getReviewItems).mockResolvedValue(ok([missingItems[0]]))
    vi.mocked(resolveReviewItem).mockResolvedValue(ok({ resolved: missingItems[0], task: null }))
    setup({ view: 'review' })
    await userEvent.click(await screen.findByRole('button', { name: /descartar tarea x1/i }))
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Descartar' }))
    expect(await screen.findByRole('heading', { name: 'Todo revisado' })).toBeTruthy()
  })

  it('cada sincronización (syncVersion) vuelve a pedir los avisos', async () => {
    vi.mocked(getReviewItems).mockResolvedValueOnce(ok([])).mockResolvedValue(ok(missingItems))
    const { rerender } = setup({ view: 'review' })
    expect(await screen.findByRole('heading', { name: 'Todo revisado' })).toBeTruthy()
    rerender(1)
    expect(await screen.findByRole('heading', { name: 'Tarea x1' })).toBeTruthy()
    expect(vi.mocked(getReviewItems)).toHaveBeenCalledTimes(2)
  })
})

describe('MoodlePage — archivo antiguo de la v0.2', () => {
  const archived: ArchivedTask = { ...task('old', { title: 'Tarea antigua' }), archivedAt: '2026-12-01T10:00:00.000Z', deletableAt: '2026-12-03T10:00:00.000Z', readyToDelete: true }

  it('si existen tareas archivadas se siguen mostrando, para que no queden inaccesibles', async () => {
    vi.mocked(getReviewItems).mockResolvedValue(ok([]))
    vi.mocked(getArchivedTasks).mockResolvedValue(ok([archived]))
    setup({ view: 'review' })
    expect(await screen.findByText('Tarea antigua')).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'Todo revisado' })).toBeNull()
  })

  it('«Confirmar» la devuelve a las tareas y recarga', async () => {
    vi.mocked(getReviewItems).mockResolvedValue(ok([]))
    vi.mocked(getArchivedTasks).mockResolvedValue(ok([archived]))
    vi.mocked(confirmTask).mockResolvedValue(ok(task('old')))
    const { onDataChanged } = setup({ view: 'review' })
    await userEvent.click(await screen.findByRole('button', { name: /confirmar tarea antigua/i }))
    expect(vi.mocked(confirmTask)).toHaveBeenCalledWith('old')
    await waitFor(() => expect(onDataChanged).toHaveBeenCalled())
  })

  it('sin tareas archivadas no hay ningún rastro del archivo antiguo', async () => {
    vi.mocked(getReviewItems).mockResolvedValue(ok(missingItems))
    setup({ view: 'review' })
    await screen.findByRole('heading', { name: 'Tarea x1' })
    expect(screen.queryByText(/Archivadas \(/)).toBeNull()
  })
})
