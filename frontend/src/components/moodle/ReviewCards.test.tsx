// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ReviewAction } from '../../api/review'
import { ChangedCard, DuplicateCard, MissingCard, ReturnedCard } from './ReviewCards'
import { NOW, at, review, subjects, task } from './testData'

afterEach(cleanup)

type Resolve = (action: ReviewAction) => Promise<string>
const base = (onResolve: Resolve = vi.fn<Resolve>(async () => '')) => ({ busy: false, now: NOW, subjects, timeFormat: '24h' as const, onResolve })
const inList = (ui: React.ReactElement) => render(<ul>{ui}</ul>)

describe('MissingCard — «Ya no está en Moodle» (22 y 38)', () => {
  const item = review('r1', { taskId: 't1' })
  const t = task('t1', { title: 'Foro 3 — Ética profesional', subjectId: 'etica', dueDate: '2026-12-10' })

  it('muestra título, materia, vencimiento y desde cuándo no está', () => {
    inList(<MissingCard {...base()} item={item} task={t} />)
    expect(screen.getByRole('heading', { name: 'Foro 3 — Ética profesional' })).toBeTruthy()
    expect(screen.getByText('Ética')).toBeTruthy()
    expect(screen.getByText(/venció el 10 dic/)).toBeTruthy()
    expect(screen.getByText(/ya no está desde hoy 15:58/)).toBeTruthy()
  })

  it('«Conservar» resuelve con keep, sin pedir confirmación', async () => {
    const onResolve = vi.fn<Resolve>(async () => '')
    inList(<MissingCard {...base(onResolve)} item={item} task={t} />)
    await userEvent.click(screen.getByRole('button', { name: /conservar/i }))
    expect(onResolve).toHaveBeenCalledWith({ action: 'keep' })
  })

  it('«Descartar» borra: pide confirmación y solo al confirmar envía discard', async () => {
    const onResolve = vi.fn<Resolve>(async () => '')
    inList(<MissingCard {...base(onResolve)} item={item} task={t} />)
    await userEvent.click(screen.getByRole('button', { name: /descartar/i }))
    const dialog = screen.getByRole('dialog')
    expect(dialog.textContent).toMatch(/no se vuelve a importar/i)
    expect(onResolve).not.toHaveBeenCalled()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Descartar' }))
    expect(onResolve).toHaveBeenCalledWith({ action: 'discard' })
  })

  it('cancelar la confirmación no envía nada', async () => {
    const onResolve = vi.fn<Resolve>(async () => '')
    inList(<MissingCard {...base(onResolve)} item={item} task={t} />)
    await userEvent.click(screen.getByRole('button', { name: /descartar/i }))
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(onResolve).not.toHaveBeenCalled()
  })

  it('si el servidor falla al descartar, el diálogo explica por qué y sigue abierto', async () => {
    const onResolve = vi.fn<Resolve>(async () => 'Falló el servidor.')
    inList(<MissingCard {...base(onResolve)} item={item} task={t} />)
    await userEvent.click(screen.getByRole('button', { name: /descartar/i }))
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Descartar' }))
    expect((await screen.findByRole('alert')).textContent).toContain('Falló el servidor.')
    expect(screen.getByRole('dialog')).toBeTruthy()
  })

  it('con borrado automático dice cuándo se borra', () => {
    inList(<MissingCard {...base()} item={review('r2', { autoDeleteAt: at(13, 15, 58) })} task={t} />)
    expect(screen.getByText(/se borra mañana/)).toBeTruthy()
  })

  it('un error de «Conservar» se muestra en la propia tarjeta', async () => {
    inList(<MissingCard {...base(vi.fn<Resolve>(async () => 'Sin conexión.'))} item={item} task={t} />)
    await userEvent.click(screen.getByRole('button', { name: /conservar/i }))
    expect((await screen.findByRole('alert')).textContent).toBe('Sin conexión.')
  })

  it('con los botones ocupados (busy) no se puede pulsar dos veces', () => {
    inList(<MissingCard {...base()} busy item={item} task={t} />)
    expect((screen.getByRole('button', { name: /conservar/i }) as HTMLButtonElement).disabled).toBe(true)
    expect((screen.getByRole('button', { name: /descartar/i }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('si no se pudo cargar la tarea, no se rompe: «Tarea no disponible» y se puede resolver igual', async () => {
    const onResolve = vi.fn<Resolve>(async () => '')
    inList(<MissingCard {...base(onResolve)} item={item} task={undefined} />)
    expect(screen.getByRole('heading', { name: 'Tarea no disponible' })).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: /conservar/i }))
    expect(onResolve).toHaveBeenCalledWith({ action: 'keep' })
  })
})

describe('ReturnedCard — «Volvió a Moodle» (39)', () => {
  const item = review('r1', { type: 'returned', keptAt: at(8, 10, 0) })
  const t = task('t1', { title: 'Práctica 4 — Normalización', subjectId: 'redes', linkedToMoodle: false })

  it('cuenta la historia: la conservaste el… y volvió hoy', () => {
    inList(<ReturnedCard {...base()} item={item} task={t} />)
    expect(screen.getByText(/la conservaste el 8 dic/)).toBeTruthy()
    expect(screen.getByText(/volvió a Moodle hoy 15:58/)).toBeTruthy()
  })

  it('«Vincular con Moodle» → relink y «Mantener separada» → keepSeparate', async () => {
    const onResolve = vi.fn<Resolve>(async () => '')
    inList(<ReturnedCard {...base(onResolve)} item={item} task={t} />)
    await userEvent.click(screen.getByRole('button', { name: /vincular/i }))
    await userEvent.click(screen.getByRole('button', { name: /mantener .* separada/i }))
    expect(onResolve.mock.calls.map((c) => c[0])).toEqual([{ action: 'relink' }, { action: 'keepSeparate' }])
  })
})

describe('ChangedCard — «Cambió en Moodle» (24)', () => {
  const item = review('r1', {
    type: 'changed',
    changes: [
      { field: 'dueDate', before: '2026-12-17', after: '2026-12-19' },
      { field: 'description', before: '', after: 'Se añadió el enunciado en PDF' },
      { field: 'subjectId', before: 'redes', after: null },
    ],
  })

  it('muestra cada cambio de «tu versión» a «lo de Moodle» con nombres legibles', () => {
    inList(<ChangedCard {...base()} item={item} task={task('t1', { title: 'Taller de subredes', subjectId: 'redes' })} />)
    expect(screen.getByText('Fecha')).toBeTruthy()
    expect(screen.getByText('Jue 17 dic')).toBeTruthy()
    expect(screen.getByText('Sáb 19 dic')).toBeTruthy()
    expect(screen.getByText('(vacío)')).toBeTruthy()
    expect(screen.getByText('Se añadió el enunciado en PDF')).toBeTruthy()
    expect(screen.getByText('Sin materia')).toBeTruthy()
  })

  it('una tarea completada añade «Completada → Sigue completada» (Moodle nunca la cambia)', () => {
    inList(<ChangedCard {...base()} item={item} task={task('t1', { completed: true })} />)
    expect(screen.getByText('Sigue completada')).toBeTruthy()
  })

  it('una pendiente no muestra la fila de estado', () => {
    inList(<ChangedCard {...base()} item={item} task={task('t1', { completed: false })} />)
    expect(screen.queryByText('Sigue completada')).toBeNull()
  })

  it('«Volver a mi versión» → keepMine; «Aceptar lo de Moodle» → acceptMoodle', async () => {
    const onResolve = vi.fn<Resolve>(async () => '')
    inList(<ChangedCard {...base(onResolve)} item={item} task={task('t1', { title: 'Taller' })} />)
    await userEvent.click(screen.getByRole('button', { name: /volver a mi versión/i }))
    await userEvent.click(screen.getByRole('button', { name: /aceptar lo de moodle/i }))
    expect(onResolve.mock.calls.map((c) => c[0])).toEqual([{ action: 'keepMine' }, { action: 'acceptMoodle' }])
  })
})

describe('DuplicateCard — «Posible duplicado» (23)', () => {
  const moodle = task('m', { source: 'moodle', title: 'Entregar informe de laboratorio de Redes', description: 'Subir el PDF', subjectId: 'redes', priority: 'high' })
  const mine = task('u', { source: 'manual', linkedToMoodle: false, title: 'Informe laboratorio redes', subjectId: 'redes' })
  const item = review('r1', { type: 'duplicate', taskId: 'm', otherTaskId: 'u', similarity: 86 })

  it('enseña las dos tareas, la de Moodle primero, y el porcentaje', () => {
    inList(<DuplicateCard {...base()} item={item} taskA={mine} taskB={moodle} />)
    expect(screen.getByText('86 %')).toBeTruthy()
    const headings = screen.getAllByText(/importada de moodle|creada por ti/i).map((e) => e.textContent)
    expect(headings).toEqual(['Importada de Moodle', 'Creada por ti'])
  })

  it('«Mantener ambas» resuelve con keepBoth sin confirmar', async () => {
    const onResolve = vi.fn<Resolve>(async () => '')
    inList(<DuplicateCard {...base(onResolve)} item={item} taskA={moodle} taskB={mine} />)
    await userEvent.click(screen.getByRole('button', { name: 'Mantener ambas' }))
    expect(onResolve).toHaveBeenCalledWith({ action: 'keepBoth' })
  })

  it('«Quedarme con la mía» borra la de Moodle: confirma y envía keepOne con SU id', async () => {
    const onResolve = vi.fn<Resolve>(async () => '')
    inList(<DuplicateCard {...base(onResolve)} item={item} taskA={moodle} taskB={mine} />)
    await userEvent.click(screen.getByRole('button', { name: 'Quedarme con la mía' }))
    const dialog = screen.getByRole('dialog')
    expect(dialog.textContent).toContain('Se borra «Entregar informe de laboratorio de Redes»')
    expect(dialog.textContent).toMatch(/no se volverá a importar/)
    expect(onResolve).not.toHaveBeenCalled()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Quedarme con esta' }))
    expect(onResolve).toHaveBeenCalledWith({ action: 'keepOne', keepTaskId: 'u' })
  })

  it('«Quedarme con la de Moodle» envía keepOne con el id de la de Moodle', async () => {
    const onResolve = vi.fn<Resolve>(async () => '')
    inList(<DuplicateCard {...base(onResolve)} item={item} taskA={moodle} taskB={mine} />)
    await userEvent.click(screen.getByRole('button', { name: 'Quedarme con la de Moodle' }))
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Quedarme con esta' }))
    expect(onResolve).toHaveBeenCalledWith({ action: 'keepOne', keepTaskId: 'm' })
  })

  it('el orden en que llegan las tareas no cambia qué se borra', async () => {
    const onResolve = vi.fn<Resolve>(async () => '')
    inList(<DuplicateCard {...base(onResolve)} item={item} taskA={mine} taskB={moodle} />)
    await userEvent.click(screen.getByRole('button', { name: 'Quedarme con la mía' }))
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Quedarme con esta' }))
    expect(onResolve).toHaveBeenCalledWith({ action: 'keepOne', keepTaskId: 'u' })
  })

  it('si falta una de las dos tareas, solo ofrece «Mantener ambas»', () => {
    inList(<DuplicateCard {...base()} item={item} taskA={moodle} taskB={undefined} />)
    expect(screen.getByRole('button', { name: 'Mantener ambas' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: /quedarme/i })).toBeNull()
  })
})
