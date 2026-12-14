import { describe, expect, it } from 'vitest'
import { htmlToText, IcalParseError, parseIcal } from './ical.parser.js'

const wrap = (...events: string[]) => `BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//test//ES\r\n${events.join('\r\n')}\r\nEND:VCALENDAR\r\n`
const vevent = (...lines: string[]) => ['BEGIN:VEVENT', ...lines, 'END:VEVENT'].join('\r\n')

// Fecha local 'AAAA-MM-DD' de un instante, para que los tests no dependan de la zona del servidor.
function localDay(iso: string): string {
  const d = new Date(iso)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

describe('parseIcal — campos', () => {
  it('lee UID, resumen, descripción, fechas, categorías, enlace y última modificación', () => {
    const [event] = parseIcal(
      wrap(
        vevent(
          'UID:42@x',
          'SUMMARY:Entrega 1',
          'DESCRIPTION:Hola',
          'DTSTART:20261030T235900Z',
          'DTEND:20261031T010000Z',
          'LAST-MODIFIED:20261001T100000Z',
          'URL:https://moodle.test/mod/assign/view.php?id=7',
          'CATEGORIES:CURSO_A',
        ),
      ),
    )
    expect(event).toEqual({
      uid: '42@x',
      summary: 'Entrega 1',
      description: 'Hola',
      dueDate: localDay('2026-10-30T23:59:00Z'),
      due: { kind: 'instant', instant: '2026-10-30T23:59:00.000Z' },
      start: '2026-10-30T23:59:00.000Z',
      end: '2026-10-31T01:00:00.000Z',
      lastModified: '2026-10-01T10:00:00.000Z',
      url: 'https://moodle.test/mod/assign/view.php?id=7',
      categories: ['CURSO_A'],
    })
  })

  it('procesa varios eventos', () => {
    const events = parseIcal(
      wrap(vevent('UID:1', 'SUMMARY:A'), vevent('UID:2', 'SUMMARY:B'), vevent('UID:3', 'SUMMARY:C')),
    )
    expect(events.map((e) => e.uid)).toEqual(['1', '2', '3'])
  })

  it('un evento incompleto (sin descripción, fecha, enlace ni categorías) no rompe la lectura', () => {
    const [event] = parseIcal(wrap(vevent('UID:1', 'SUMMARY:Solo título')))
    expect(event).toEqual({
      uid: '1',
      summary: 'Solo título',
      description: '',
      dueDate: null,
      due: null,
      start: null,
      end: null,
      lastModified: null,
      url: null,
      categories: [],
    })
  })

  it('ignora los eventos sin UID', () => {
    expect(parseIcal(wrap(vevent('SUMMARY:Sin uid')))).toEqual([])
  })

  it('admite varias categorías, en una o en varias líneas', () => {
    const [event] = parseIcal(wrap(vevent('UID:1', 'CATEGORIES:A,B', 'CATEGORIES:C')))
    expect(event.categories).toEqual(['A', 'B', 'C'])
  })

  it('sin DTSTART usa DTEND como fecha límite', () => {
    const [event] = parseIcal(wrap(vevent('UID:1', 'DTEND;VALUE=DATE:20261112')))
    expect(event.dueDate).toBe('2026-11-12')
    expect(event.start).toBeNull()
  })
})

describe('parseIcal — texto', () => {
  it('une las líneas largas plegadas (continúan con espacio o tabulador)', () => {
    const [event] = parseIcal(wrap(vevent('UID:1', 'DESCRIPTION:Primera parte de una descripci', ' on muy larga\r\n\tcon tabulador')))
    expect(event.description).toBe('Primera parte de una descripcion muy largacon tabulador')
  })

  it('interpreta los caracteres escapados: \\n \\, \\; y \\\\', () => {
    const [event] = parseIcal(wrap(vevent('UID:1', 'SUMMARY:Uno\\, dos\\; tres', 'DESCRIPTION:linea1\\nlinea2\\\\barra')))
    expect(event.summary).toBe('Uno, dos; tres')
    expect(event.description).toBe('linea1\nlinea2\\barra')
  })

  it('conserva los acentos y la eñe', () => {
    const [event] = parseIcal(wrap(vevent('UID:1', 'SUMMARY:Ingeniería: diseño')))
    expect(event.summary).toBe('Ingeniería: diseño')
  })
})

describe('parseIcal — fechas y zonas horarias', () => {
  it('una hora UTC se convierte a la fecha local del servidor', () => {
    const [event] = parseIcal(wrap(vevent('UID:1', 'DTSTART:20261030T235900Z')))
    expect(event.dueDate).toBe(localDay('2026-10-30T23:59:00Z'))
  })

  it('una hora con TZID definido en VTIMEZONE se resuelve a su instante real', () => {
    const tz = [
      'BEGIN:VTIMEZONE',
      'TZID:America/Guayaquil',
      'BEGIN:STANDARD',
      'DTSTART:19700101T000000',
      'TZOFFSETFROM:-0500',
      'TZOFFSETTO:-0500',
      'END:STANDARD',
      'END:VTIMEZONE',
    ].join('\r\n')
    const [event] = parseIcal(wrap(tz, vevent('UID:1', 'DTSTART;TZID=America/Guayaquil:20261030T233000')))
    // 23:30 en UTC-5 son las 04:30 UTC del día siguiente.
    expect(event.start).toBe('2026-10-31T04:30:00.000Z')
    expect(event.dueDate).toBe(localDay('2026-10-31T04:30:00Z'))
  })

  it('un TZID sin VTIMEZONE se trata como hora local escrita (el día no se mueve)', () => {
    const [event] = parseIcal(wrap(vevent('UID:1', 'DTSTART;TZID=Europe/Madrid:20261030T233000')))
    expect(event.dueDate).toBe('2026-10-30')
  })

  it('una fecha sin hora (VALUE=DATE) es ese día, sin conversiones', () => {
    const [event] = parseIcal(wrap(vevent('UID:1', 'DTSTART;VALUE=DATE:20261112')))
    expect(event.dueDate).toBe('2026-11-12')
    expect(event.start).toBe('2026-11-12')
  })

  it('una hora flotante (sin Z ni TZID) es ese día', () => {
    const [event] = parseIcal(wrap(vevent('UID:1', 'DTSTART:20261112T235900')))
    expect(event.dueDate).toBe('2026-11-12')
  })
})

describe('parseIcal — contenido inválido', () => {
  it.each([
    ['HTML de una página de login', '<html><body>Inicia sesión</body></html>'],
    ['calendario cortado', 'BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nUID:1\r\n'],
    ['basura binaria', '\u0000\u0001\u0002 no es texto'],
  ])('lanza IcalParseError con %s', (_name, text) => {
    expect(() => parseIcal(text)).toThrow(IcalParseError)
  })

  it('un calendario sin eventos devuelve una lista vacía', () => {
    expect(parseIcal(wrap())).toEqual([])
  })
})

describe('htmlToText', () => {
  it('quita etiquetas y decodifica entidades básicas', () => {
    expect(htmlToText('<p>Sube el <b>PDF</b>&nbsp;ya &amp; listo</p><p>Fin</p>')).toBe('Sube el PDF ya & listo\nFin')
  })
})

// CP-007: el vencimiento «crudo» (sin decidir la zona horaria; eso lo hace resolveDue).
describe('parseIcal — due (vencimiento sin interpretar)', () => {
  const dueOf = (...lines: string[]) => parseIcal(wrap(vevent('UID:1@x', ...lines)))[0].due

  it('un día completo (VALUE=DATE) es «date» y no trae hora', () => {
    expect(dueOf('DTSTART;VALUE=DATE:20261112')).toEqual({ kind: 'date', date: '2026-11-12' })
  })
  it('una hora en UTC (Z) es un instante exacto', () => {
    expect(dueOf('DTSTART:20261031T045900Z')).toEqual({ kind: 'instant', instant: '2026-10-31T04:59:00.000Z' })
  })
  it('una hora con TZID se convierte al instante equivalente', () => {
    expect(dueOf('DTSTART;TZID=UTC:20261031T045900')).toEqual({ kind: 'instant', instant: '2026-10-31T04:59:00.000Z' })
  })
  it('una hora «flotante» (sin zona) se conserva tal cual', () => {
    expect(dueOf('DTSTART:20261030T225000')).toEqual({ kind: 'floating', date: '2026-10-30', time: '22:50' })
  })
  it('sin DTSTART, el fin sirve de vencimiento; sin ninguno, null', () => {
    expect(dueOf('DTEND:20261031T045900Z')).toEqual({ kind: 'instant', instant: '2026-10-31T04:59:00.000Z' })
    expect(dueOf('SUMMARY:Sin fecha')).toBeNull()
  })
})
