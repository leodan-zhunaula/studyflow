// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { Badge } from './Badge'

afterEach(cleanup)

describe('Badge', () => {
  it('muestra su texto con la forma de pastilla', () => {
    render(<Badge>Sin materia</Badge>)
    expect(screen.getByText('Sin materia').className).toContain('rounded-full')
  })

  it('cada tono aplica los tokens de fondo y texto de su estado', () => {
    render(<Badge tone="danger">Vencida</Badge>)
    const className = screen.getByText('Vencida').className
    expect(className).toContain('bg-status-danger-soft')
    expect(className).toContain('text-status-danger-text')
  })

  it('acepta clases extra (color de materia) y un título', () => {
    render(
      <Badge className="bg-subject-blue-soft text-subject-blue-text" title="Ayuda">
        Redes
      </Badge>,
    )
    const el = screen.getByText('Redes')
    expect(el.className).toContain('bg-subject-blue-soft')
    expect(el.getAttribute('title')).toBe('Ayuda')
  })
})
