import { describe, expect, it } from 'vitest'
import { dueDateFromIcal, htmlToText, parseIcal } from './ical.parser.js'

const wrap = (body: string) => `BEGIN:VCALENDAR\r\nVERSION:2.0\r\n${body}\r\nEND:VCALENDAR\r\n`

describe('parseIcal', () => {
  it('lee los campos de un evento', () => {
    const events = parseIcal(
      wrap('BEGIN:VEVENT\r\nUID:42@x\r\nSUMMARY:Entrega 1\r\nDESCRIPTION:Hola\r\nDTSTART:20261030T235900Z\r\nCATEGORIES:Redes\r\nEND:VEVENT'),
    )
    expect(events).toEqual([
      { uid: '42@x', summary: 'Entrega 1', description: 'Hola', start: '20261030T235900Z', category: 'Redes' },
    ])
  })

  it('une líneas plegadas y desescapa el texto', () => {
    const events = parseIcal(
      wrap('BEGIN:VEVENT\r\nUID:1\r\nSUMMARY:Uno\\, dos\\; tres\r\nDESCRIPTION:linea\\nlarga que se\r\n  pliega\r\nEND:VEVENT'),
    )
    expect(events[0].summary).toBe('Uno, dos; tres')
    expect(events[0].description).toBe('linea\nlarga que se pliega')
  })

  it('acepta propiedades con parámetros (DTSTART;VALUE=DATE)', () => {
    const events = parseIcal(wrap('BEGIN:VEVENT\r\nUID:1\r\nSUMMARY:A\r\nDTSTART;VALUE=DATE:20261112\r\nEND:VEVENT'))
    expect(events[0].start).toBe('20261112')
  })

  it('un evento sin fecha ni curso queda con start y category null', () => {
    const events = parseIcal(wrap('BEGIN:VEVENT\r\nUID:1\r\nSUMMARY:A\r\nEND:VEVENT'))
    expect(events[0]).toMatchObject({ start: null, category: null })
  })

  it('ignora eventos sin UID y textos que no son calendarios', () => {
    expect(parseIcal(wrap('BEGIN:VEVENT\r\nSUMMARY:Sin uid\r\nEND:VEVENT'))).toEqual([])
    expect(parseIcal('')).toEqual([])
    expect(parseIcal('<html>no soy un calendario</html>')).toEqual([])
  })
})

describe('dueDateFromIcal', () => {
  it('fecha sin hora y hora flotante se usan tal cual', () => {
    expect(dueDateFromIcal('20261112')).toBe('2026-11-12')
    expect(dueDateFromIcal('20261112T235900')).toBe('2026-11-12')
  })

  it('una hora UTC se convierte a la fecha local del servidor', () => {
    const utc = new Date(Date.UTC(2026, 9, 30, 23, 59, 0))
    const expected = `${utc.getFullYear()}-${String(utc.getMonth() + 1).padStart(2, '0')}-${String(utc.getDate()).padStart(2, '0')}`
    expect(dueDateFromIcal('20261030T235900Z')).toBe(expected)
  })

  it('devuelve null si falta o es inválida', () => {
    expect(dueDateFromIcal(null)).toBeNull()
    expect(dueDateFromIcal('')).toBeNull()
    expect(dueDateFromIcal('mañana')).toBeNull()
    expect(dueDateFromIcal('20261340')).toBeNull()
  })
})

describe('htmlToText', () => {
  it('quita etiquetas y decodifica entidades básicas', () => {
    expect(htmlToText('<p>Sube el <b>PDF</b>&nbsp;ya &amp; listo</p><p>Fin</p>')).toBe('Sube el PDF ya & listo\nFin')
  })
})
