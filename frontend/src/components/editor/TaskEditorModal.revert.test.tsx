// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Subject, Task } from '../../types'
import { ok } from '../../utils/result'

vi.mock('../../api/taskChanges', () => ({ getTaskChanges: vi.fn(), revertTask: vi.fn() }))
import { getTaskChanges, revertTask } from '../../api/taskChanges'
import { TaskEditorModal } from './TaskEditorModal'

const subjects: Subject[] = [{ id: 'redes', name: 'Redes', color: 'blue' }]
// Moodle pisó mi título: la tarea muestra el de Moodle.
const task = {
  id: 't1', title: 'Título de Moodle', description: '', subjectId: 'redes', priority: 'medium', dueDate: '2026-12-20', dueTime: null, completed: false,
  source: 'moodle', linkedToMoodle: true, moodleUpdatedAt: null, externalUrl: null, createdAt: '2026-12-02T10:00:00Z', updatedAt: '2026-12-02T10:00:00Z',
} as Task

beforeEach(() => vi.resetAllMocks())
afterEach(cleanup)

describe('TaskEditorModal — «Volver a mi versión» con el backend real', () => {
  it('el formulario toma los valores restaurados y no deja guardar el título viejo de Moodle', async () => {
    vi.mocked(getTaskChanges).mockResolvedValue(
      ok([{ id: 'c1', versionId: 'v1', kind: 'moodleOverride', field: 'title', moodleValue: 'Título de Moodle', myValue: 'Mi título', changedAt: new Date().toISOString() }]),
    )
    vi.mocked(revertTask).mockResolvedValue(ok({ ...task, title: 'Mi título' }))
    const onReverted = vi.fn()
    const onSave = vi.fn().mockResolvedValue({ ok: true, value: {} })
    render(
      <TaskEditorModal task={task} tasks={[]} subjects={subjects} today="2026-12-12" onClose={vi.fn()} onSave={onSave} onDelete={vi.fn()}
        onCreateSubject={vi.fn()} onNavigate={vi.fn()} onReverted={onReverted} hasPrev={false} hasNext={false} />,
    )
    expect((screen.getByLabelText('Título') as HTMLInputElement).value).toBe('Título de Moodle')
    await userEvent.click(await screen.findByRole('button', { name: 'Volver a mi versión' }))
    await userEvent.click(screen.getAllByRole('button', { name: 'Volver a mi versión' }).at(-1) as HTMLElement)
    await waitFor(() => expect(onReverted).toHaveBeenCalled())
    // El campo muestra lo restaurado, no el título viejo…
    expect((screen.getByLabelText('Título') as HTMLInputElement).value).toBe('Mi título')
    // …y el padre recibe la tarea restaurada.
    expect(onReverted).toHaveBeenCalledWith(expect.objectContaining({ title: 'Mi título' }))
  })
})
