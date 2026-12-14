// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ReviewAction, ReviewItem } from '../../api/review'
import type { Settings } from '../../settings/types'
import type { Task } from '../../types'
import type { ReviewTab } from '../../utils/reviewView'
import { ReviewPanel } from './ReviewPanel'
import { NOW, at, review, settings as defaultSettings, subjects, task } from './testData'

afterEach(cleanup)

const tasks: Record<string, Task> = {
  t1: task('t1', { title: 'Foro 3', subjectId: 'etica' }),
  t2: task('t2', { title: 'Cuestionario de repaso', subjectId: 'redes' }),
  m: task('m', { title: 'Informe Redes', source: 'moodle' }),
  u: task('u', { title: 'Informe redes', source: 'manual' }),
}

function setup(items: ReviewItem[], opts: { settings?: Settings; tab?: ReviewTab; loading?: boolean; error?: string; legacy?: boolean } = {}) {
  const onResolve = vi.fn<(item: ReviewItem, action: ReviewAction) => Promise<string>>(async () => '')
  const onOpenSyncSettings = vi.fn()
  const onBackToSummary = vi.fn()
  function Harness() {
    const [tab, setTab] = useState<ReviewTab>(opts.tab ?? 'missing')
    return (
      <ReviewPanel
        items={items}
        loading={opts.loading ?? false}
        error={opts.error ?? ''}
        settings={opts.settings ?? defaultSettings}
        subjects={subjects}
        now={NOW}
        busyId={null}
        taskFor={(id) => (id ? tasks[id] : undefined)}
        onResolve={onResolve}
        onOpenSyncSettings={onOpenSyncSettings}
        onBackToSummary={onBackToSummary}
        tab={tab}
        onChangeTab={setTab}
        legacy={opts.legacy ? <p>Archivo antiguo</p> : undefined}
      />
    )
  }
  render(<Harness />)
  return { onResolve, onOpenSyncSettings, onBackToSummary }
}

const mixed = [
  review('a', { type: 'missing', taskId: 't1' }),
  review('b', { type: 'missing', taskId: 't2' }),
  review('c', { type: 'duplicate', taskId: 'm', otherTaskId: 'u', similarity: 86 }),
  review('d', { type: 'changed', taskId: 't1', changes: [{ field: 'title', before: 'a', after: 'b' }] }),
]

describe('ReviewPanel — pestañas y contadores', () => {
  it('cuatro pestañas con su contador (los «volvió» cuentan en «Ya no está»)', () => {
    setup([...mixed, review('e', { type: 'returned', taskId: 't2' })])
    const tabs = screen.getAllByRole('tab')
    expect(tabs.map((t) => t.textContent)).toEqual(['Ya no está en Moodle3', 'Posible duplicado1', 'Cambió en Moodle1', 'Materias2'])
  })

  it('cambia de pestaña con clic y marca la activa', async () => {
    setup(mixed)
    expect(screen.getByRole('tab', { name: /ya no está/i }).getAttribute('aria-selected')).toBe('true')
    await userEvent.click(screen.getByRole('tab', { name: /cambió en moodle/i }))
    expect(screen.getByRole('tab', { name: /cambió en moodle/i }).getAttribute('aria-selected')).toBe('true')
    expect(screen.getByText(/moodle cambió estas tareas/i)).toBeTruthy()
  })

  it('con el teclado: flechas ← → mueven entre pestañas (y dan la vuelta)', async () => {
    setup(mixed)
    screen.getByRole('tab', { name: /ya no está/i }).focus()
    await userEvent.keyboard('{ArrowRight}')
    expect(document.activeElement).toBe(screen.getByRole('tab', { name: /posible duplicado/i }))
    await userEvent.keyboard('{ArrowLeft}{ArrowLeft}')
    expect(document.activeElement).toBe(screen.getByRole('tab', { name: /materias/i }))
  })

  it('solo la pestaña activa entra en el orden de Tab (roving tabindex)', () => {
    setup(mixed)
    const tabs = screen.getAllByRole('tab')
    expect(tabs.map((t) => t.getAttribute('tabindex'))).toEqual(['0', '-1', '-1', '-1'])
  })

  it('el panel está enlazado con su pestaña (aria-labelledby)', () => {
    setup(mixed)
    const panel = screen.getByRole('tabpanel')
    expect(panel.getAttribute('aria-labelledby')).toBe(screen.getByRole('tab', { name: /ya no está/i }).id)
  })
})

describe('ReviewPanel — «Ya no está en Moodle»', () => {
  it('modo «mantener»: explica el modo y «Cambiar» lleva a Configuración', async () => {
    const { onOpenSyncSettings } = setup(mixed)
    expect(screen.getByText('Modo: mantener hasta que yo revise')).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: 'Cambiar' }))
    expect(onOpenSyncSettings).toHaveBeenCalled()
  })

  it('modo «borrar solas»: dice los días y el plazo mínimo', () => {
    setup(mixed, { settings: { ...defaultSettings, missingTaskMode: 'autoDelete', autoDeleteDays: 3 } })
    expect(screen.getByText('Modo: se borran solas a los 3 días')).toBeTruthy()
    expect(screen.getByText(/mínimo 3 días/)).toBeTruthy()
  })

  it('pantalla 38: avisa de lo que se borra en menos de 24 h', () => {
    const items = [review('a', { taskId: 't2', autoDeleteAt: at(13, 15, 58) }), review('b', { taskId: 't1', autoDeleteAt: at(15, 15, 58) })]
    setup(items, { settings: { ...defaultSettings, missingTaskMode: 'autoDelete', autoDeleteDays: 3 } })
    expect(screen.getByText('1 tarea se borra en menos de 24 horas')).toBeTruthy()
    expect(screen.getByText(/«Cuestionario de repaso» se borrará el 13 dic a las 15:58/)).toBeTruthy()
  })

  it('con el modo «mantener» nunca muestra el aviso de borrado', () => {
    setup(mixed)
    expect(screen.queryByText(/se borra en menos de 24 horas/)).toBeNull()
  })

  it('las tarjetas «volvió a Moodle» salen antes que las «ya no está»', () => {
    setup([review('a', { type: 'missing', taskId: 't1' }), review('b', { type: 'returned', taskId: 't2', keptAt: at(8) })])
    const headings = screen.getAllByRole('heading', { level: 4 }).map((h) => h.textContent)
    expect(headings).toEqual(['Cuestionario de repaso', 'Foro 3'])
  })

  it('resolver una tarjeta avisa a la página con el aviso y la acción', async () => {
    const { onResolve } = setup(mixed)
    await userEvent.click(screen.getByRole('button', { name: /conservar foro 3/i }))
    expect(onResolve).toHaveBeenCalledWith(expect.objectContaining({ id: 'a' }), { action: 'keep' })
  })

  it('muestra el archivo antiguo (v0.2) solo cuando se le pasa', () => {
    setup(mixed, { legacy: true })
    expect(screen.getByText('Archivo antiguo')).toBeTruthy()
  })
})

describe('ReviewPanel — otras pestañas', () => {
  it('«Posible duplicado» explica que las copias exactas ya se descartaron solas', async () => {
    setup(mixed, { tab: 'duplicate' })
    expect(screen.getByText(/ya descartó solas las copias exactas/i)).toBeTruthy()
    expect(screen.getByText('86 %')).toBeTruthy()
  })

  it('«Materias» (pantalla 25) muestra avisos de EJEMPLO y lo dice', () => {
    setup(mixed, { tab: 'subject' })
    expect(screen.getByText(/Datos de ejemplo/i)).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Materia nueva de Moodle' })).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Materia parecida' })).toBeTruthy()
  })

  it('«Materias»: fusionar quita la tarjeta y baja el contador', async () => {
    setup(mixed, { tab: 'subject' })
    await userEvent.click(screen.getByRole('button', { name: /Fusionar en «Redes»/ }))
    expect(screen.queryByRole('heading', { name: 'Materia parecida' })).toBeNull()
    expect(screen.getAllByRole('tab').at(-1)?.textContent).toBe('Materias1')
  })

  it('«Materias»: un nombre vacío no se puede guardar', async () => {
    setup(mixed, { tab: 'subject' })
    const input = screen.getByLabelText('Nombre de la materia')
    await userEvent.clear(input)
    expect((screen.getByRole('button', { name: 'Guardar nombre' }) as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByText('Escribe un nombre para la materia.')).toBeTruthy()
  })

  it('una pestaña vacía dice «Nada pendiente aquí» si hay avisos en otras', async () => {
    setup([review('a', { taskId: 't1' })], { tab: 'changed' })
    expect(screen.getByText('Nada pendiente aquí.')).toBeTruthy()
  })
})

describe('ReviewPanel — estados', () => {
  it('pantalla 40: sin ningún aviso → «Todo revisado» y vuelta al Resumen', async () => {
    const { onBackToSummary } = setup([])
    expect(screen.getByRole('heading', { name: 'Todo revisado' })).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: 'Volver al Resumen' }))
    expect(onBackToSummary).toHaveBeenCalled()
  })

  it('con archivo antiguo pendiente NO dice «Todo revisado»', () => {
    setup([], { legacy: true })
    expect(screen.queryByRole('heading', { name: 'Todo revisado' })).toBeNull()
    expect(screen.getByText('Archivo antiguo')).toBeTruthy()
  })

  it('cargando', () => {
    setup([], { loading: true })
    expect(screen.getByRole('status').textContent).toMatch(/cargando/i)
  })

  it('error de carga con role=alert', () => {
    setup([], { error: 'Sin conexión.' })
    expect(screen.getByRole('alert').textContent).toContain('No se pudieron cargar los avisos: Sin conexión.')
  })

  it('los contenidos viven dentro del panel de pestañas', () => {
    setup(mixed)
    expect(within(screen.getByRole('tabpanel')).getByText('Foro 3')).toBeTruthy()
  })
})
