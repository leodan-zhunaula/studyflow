// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Subject } from '../types'
import type { Scope } from '../viewTypes'
import { Sidebar, type AppSection } from './Sidebar'

afterEach(cleanup)

const subjects: Subject[] = [
  { id: 'redes', name: 'Redes', color: 'blue' },
  { id: 'bd', name: 'Bases de datos', color: 'emerald' },
]

function setup(over: { section?: AppSection; scope?: Scope; moodleReviewCount?: number } = {}) {
  const handlers = {
    onSelectSection: vi.fn(),
    onSelectScope: vi.fn(),
    onOpenNewTask: vi.fn(),
    onOpenNewSubject: vi.fn(),
    onEditSubject: vi.fn(),
    onDeleteSubject: vi.fn(),
    onCloseMobile: vi.fn(),
    onOpenSettings: vi.fn(),
    onToggleTheme: vi.fn(),
    onToggleNotifications: vi.fn(),
  }
  render(
    <Sidebar
      section={over.section ?? 'tasks'}
      scope={over.scope ?? { type: 'all' }}
      counts={{ all: 24, noSubject: 2, bySubject: { redes: 5, bd: 4 } }}
      moodleReviewCount={over.moodleReviewCount ?? 7}
      documentsCount={7}
      unreadNotifications={3}
      notificationsOpen={false}
      subjects={subjects}
      isOpenMobile={false}
      settingsOpen={false}
      resolvedTheme="light"
      serverOnline
      {...handlers}
    />,
  )
  return handlers
}

describe('Sidebar (Figma)', () => {
  it('ESPACIO: Tareas con sus pendientes y Moodle con lo que hay por revisar', () => {
    setup()
    expect(screen.getByRole('button', { name: /^Tareas/ }).textContent).toContain('24')
    expect(screen.getByRole('button', { name: /^Moodle/ }).textContent).toContain('7')
  })

  it('Moodle sin avisos no muestra contador', () => {
    setup({ moodleReviewCount: 0 })
    expect(screen.getByRole('button', { name: /^Moodle/ }).textContent).toBe('Moodle')
  })

  it('ya no hay filtro por prioridad ni mini calendario (pasaron a la barra de herramientas y a la vista Calendario)', () => {
    setup()
    expect(screen.queryByText('Prioridad')).toBeNull()
    expect(screen.queryByText('Calendario')).toBeNull()
  })

  it('marca la sección activa con aria-current', () => {
    setup({ section: 'moodle' })
    expect(screen.getByRole('button', { name: /^Moodle/ }).getAttribute('aria-current')).toBe('page')
    expect(screen.getByRole('button', { name: /^Tareas/ }).getAttribute('aria-current')).toBeNull()
  })

  it('«Tareas» quita el filtro de materia y abre la sección', async () => {
    const h = setup({ scope: { type: 'subject', id: 'redes' } })
    await userEvent.click(screen.getByRole('button', { name: /^Tareas/ }))
    expect(h.onSelectScope).toHaveBeenCalledWith({ type: 'all' })
    expect(h.onSelectSection).toHaveBeenCalledWith('tasks')
  })

  it('«Moodle» abre esa sección', async () => {
    const h = setup()
    await userEvent.click(screen.getByRole('button', { name: /^Moodle/ }))
    expect(h.onSelectSection).toHaveBeenCalledWith('moodle')
  })

  it('elegir una materia filtra y lleva a Tareas (también desde Moodle)', async () => {
    const h = setup({ section: 'moodle' })
    await userEvent.click(screen.getByRole('button', { name: /^Redes/ }))
    expect(h.onSelectScope).toHaveBeenCalledWith({ type: 'subject', id: 'redes' })
    expect(h.onSelectSection).toHaveBeenCalledWith('tasks')
  })

  it('«Sin materia» es un filtro más, con su contador', async () => {
    const h = setup()
    const button = screen.getByRole('button', { name: /^Sin materia/ })
    expect(button.textContent).toContain('2')
    await userEvent.click(button)
    expect(h.onSelectScope).toHaveBeenCalledWith({ type: 'noSubject' })
  })

  it('«Añadir tarea», configuración y tema siguen disponibles', async () => {
    const h = setup()
    await userEvent.click(screen.getByRole('button', { name: /añadir tarea/i }))
    await userEvent.click(screen.getByRole('button', { name: 'Configuración' }))
    await userEvent.click(screen.getByRole('button', { name: /cambiar a tema oscuro/i }))
    expect(h.onOpenNewTask).toHaveBeenCalled()
    expect(h.onOpenSettings).toHaveBeenCalled()
    expect(h.onToggleTheme).toHaveBeenCalled()
  })
})
