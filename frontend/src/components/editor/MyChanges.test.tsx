// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { TaskChange } from '../../api/taskChanges'
import type { Subject, Task } from '../../types'
import { err, ok } from '../../utils/result'

vi.mock('../../api/taskChanges', () => ({ getTaskChanges: vi.fn(), revertTask: vi.fn() }))
import { getTaskChanges, revertTask } from '../../api/taskChanges'
import { MyChanges } from './MyChanges'

const subjects: Subject[] = [{ id: 'redes', name: 'Redes', color: 'blue' }]
const task = { id: 't1', title: 'Entrega', source: 'moodle', linkedToMoodle: true } as Task

const change = (over: Partial<TaskChange>): TaskChange => ({
  id: 'c1', versionId: 'v1', kind: 'mine', field: 'dueTime', moodleValue: '23:59', myValue: '20:00', changedAt: new Date().toISOString(), ...over,
})

beforeEach(() => vi.resetAllMocks())
afterEach(cleanup)

describe('MyChanges (pantalla 26)', () => {
  it('muestra cargando y luego las dos clases de entrada con las frases de Figma', async () => {
    vi.mocked(getTaskChanges).mockResolvedValue(
      ok([change({}), change({ id: 'c2', kind: 'moodleOverride', field: 'description', moodleValue: 'Nuevo', myValue: 'Mío' })]),
    )
    render(<MyChanges task={task} subjects={subjects} onReverted={vi.fn()} />)
    expect(screen.getByRole('status').textContent).toContain('Cargando')
    expect(await screen.findByText('Cambiaste la hora: 23:59 → 20:00.')).toBeTruthy()
    expect(screen.getByText('Moodle actualizó la descripción. Se aplicó su versión y se guardó la tuya aquí.')).toBeTruthy()
    expect(screen.getByRole('region', { name: 'Mis cambios' }).textContent).toContain('2')
  })

  it('dos campos de la MISMA versión son una sola entrada y el contador cuenta versiones', async () => {
    vi.mocked(getTaskChanges).mockResolvedValue(
      ok([
        change({ id: 'a', versionId: 'v2', field: 'dueDate', moodleValue: '2026-12-20', myValue: '2026-12-18' }),
        change({ id: 'b', versionId: 'v2', field: 'dueTime' }),
        change({ id: 'c', versionId: 'v1', kind: 'moodleOverride', field: 'description' }),
      ]),
    )
    render(<MyChanges task={task} subjects={subjects} onReverted={vi.fn()} />)
    await screen.findByText(/Cambiaste la hora/)
    expect(screen.getAllByRole('listitem')).toHaveLength(2) // 2 versiones, aunque haya 3 filas
    expect(screen.getByRole('region', { name: 'Mis cambios' }).textContent).toContain('2')
    const v2 = screen.getByText(/Cambiaste la fecha/).closest('li') as HTMLElement
    expect(v2.textContent).toContain('Cambiaste la hora')
  })

  it('vacío: dice que no cambiaste nada y desactiva «Volver a mi versión»', async () => {
    vi.mocked(getTaskChanges).mockResolvedValue(ok([]))
    render(<MyChanges task={task} subjects={subjects} onReverted={vi.fn()} />)
    expect(await screen.findByText('Todavía no has cambiado nada de esta tarea.')).toBeTruthy()
    expect((screen.getByRole('button', { name: 'Volver a mi versión' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('error: lo muestra y «Reintentar» vuelve a pedir el historial', async () => {
    vi.mocked(getTaskChanges).mockResolvedValueOnce(err({ status: 500, message: 'Error del servidor (500)' })).mockResolvedValue(ok([change({})]))
    render(<MyChanges task={task} subjects={subjects} onReverted={vi.fn()} />)
    expect((await screen.findByRole('alert')).textContent).toContain('Error del servidor (500)')
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByText(/Cambiaste la hora/)).toBeTruthy()
  })

  it('«Volver a mi versión» pide confirmar, restaura todo de una vez y avisa al padre', async () => {
    vi.mocked(getTaskChanges).mockResolvedValue(ok([change({}), change({ id: 'c2', field: 'dueDate', moodleValue: '2026-12-20', myValue: '2026-12-18' })]))
    vi.mocked(revertTask).mockResolvedValue(ok(null))
    const onReverted = vi.fn()
    render(<MyChanges task={task} subjects={subjects} onReverted={onReverted} />)
    await screen.findByText(/Cambiaste la hora/)
    await userEvent.click(screen.getByRole('button', { name: 'Volver a mi versión' }))
    // La confirmación dice QUÉ campos se restauran.
    expect(screen.getByText(/Se restaurarán todos tus cambios a la vez: hora, fecha/)).toBeTruthy()
    await userEvent.click(screen.getAllByRole('button', { name: 'Volver a mi versión' }).at(-1) as HTMLElement)
    await waitFor(() => expect(onReverted).toHaveBeenCalled())
    expect(vi.mocked(revertTask)).toHaveBeenCalledWith('t1')
    expect(await screen.findByText('Listo: la tarea volvió a tu versión.')).toBeTruthy()
    // El backend conserva el historial: se vuelve a leer en vez de suponerlo vacío.
    await waitFor(() => expect(vi.mocked(getTaskChanges)).toHaveBeenCalledTimes(2))
    expect(screen.getByText(/Cambiaste la hora/)).toBeTruthy()
  })

  it('si revertir falla, el error se ve dentro del diálogo y el historial se conserva', async () => {
    vi.mocked(getTaskChanges).mockResolvedValue(ok([change({})]))
    vi.mocked(revertTask).mockResolvedValue(err({ status: 404, message: 'La tarea ya no existe.' }))
    render(<MyChanges task={task} subjects={subjects} onReverted={vi.fn()} />)
    await screen.findByText(/Cambiaste la hora/)
    await userEvent.click(screen.getByRole('button', { name: 'Volver a mi versión' }))
    await userEvent.click(screen.getAllByRole('button', { name: 'Volver a mi versión' }).at(-1) as HTMLElement)
    expect((await screen.findByRole('alert')).textContent).toContain('La tarea ya no existe.')
    expect(screen.getByText(/Cambiaste la hora/)).toBeTruthy()
  })

  it('con el backend integrado ya no dice «datos de ejemplo»', async () => {
    vi.mocked(getTaskChanges).mockResolvedValue(ok([change({})]))
    render(<MyChanges task={task} subjects={subjects} onReverted={vi.fn()} />)
    await screen.findByText('Cambiaste la hora: 23:59 → 20:00.')
    expect(screen.queryByText(/Datos de ejemplo/)).toBeNull()
  })
})
