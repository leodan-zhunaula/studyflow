// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DescriptionField } from './DescriptionField'

afterEach(cleanup)

// El texto vive FUERA del campo (estado elevado), como en el formulario real.
function Harness({ inicial = '', onChange }: { inicial?: string; onChange?: (v: string) => void }) {
  const [value, setValue] = useState(inicial)
  return (
    <DescriptionField
      id="description"
      value={value}
      taskTitle="Entregar informe de laboratorio"
      onChange={(next) => {
        setValue(next)
        onChange?.(next)
      }}
    />
  )
}

const campo = () => screen.getByLabelText(/Descripción/) as HTMLTextAreaElement

describe('DescriptionField (v0.5, punto 2)', () => {
  it('mide 4 líneas, no se puede estirar y el texto largo se desplaza dentro', () => {
    render(<Harness inicial={'línea\n'.repeat(20)} />)
    expect(campo().rows).toBe(4)
    expect(campo().className).toContain('resize-none')
    expect(campo().className).toContain('overflow-y-auto')
    expect(screen.getByText(/Tamaño fijo de 4 líneas/)).toBeTruthy()
  })

  it('escribir en el campo avisa al formulario', async () => {
    const onChange = vi.fn()
    render(<Harness onChange={onChange} />)
    await userEvent.type(campo(), 'hola')
    expect(onChange).toHaveBeenLastCalledWith('hola')
  })

  it('«Ampliar» abre la ventana con el texto y el título de la tarea; «Listo» lo devuelve', async () => {
    render(<Harness inicial="texto corto" />)
    await userEvent.click(screen.getByRole('button', { name: 'Ampliar descripción' }))
    const dialogo = screen.getByRole('dialog')
    expect(dialogo.textContent).toContain('Entregar informe de laboratorio')
    const grande = screen.getByLabelText('Descripción de la tarea') as HTMLTextAreaElement
    expect(grande.value).toBe('texto corto')
    await userEvent.clear(grande)
    await userEvent.type(grande, 'texto ampliado')
    await userEvent.click(screen.getByRole('button', { name: 'Listo' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(campo().value).toBe('texto ampliado')
  })

  it('«Cancelar» descarta lo escrito en la ventana', async () => {
    render(<Harness inicial="original" />)
    await userEvent.click(screen.getByRole('button', { name: 'Ampliar descripción' }))
    await userEvent.type(screen.getByLabelText('Descripción de la tarea'), ' y más')
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(campo().value).toBe('original')
  })

  it('Ctrl + Enter confirma sin tocar el ratón', async () => {
    render(<Harness inicial="uno" />)
    await userEvent.click(screen.getByRole('button', { name: 'Ampliar descripción' }))
    const grande = screen.getByLabelText('Descripción de la tarea')
    await userEvent.type(grande, ' dos{Control>}{Enter}{/Control}')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(campo().value).toBe('uno dos')
  })
})
