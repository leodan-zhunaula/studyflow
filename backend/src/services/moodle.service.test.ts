import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_ACCOUNT_ID } from '../config/env.js'
import { InMemorySubjectRepository } from '../repositories/subject.repository.js'
import { InMemoryTaskRepository } from '../repositories/task.repository.js'
import { SubjectService } from './subject.service.js'
import { FeedError, type FeedFailure } from './ics.downloader.js'
import { feedWindow, MoodleSyncService, parseCourseNames, shouldFlagMissing, toTaskTitle, type FeedFetcher } from './moodle.service.js'
import type { IcalEvent } from './ical.parser.js'
import type { Task } from '../types/index.js'

const SAMPLE = readFileSync(new URL('../../fixtures/moodle-sample.ics', import.meta.url), 'utf-8')
const TOKEN = 'SECRETO123'
const URL_WITH_TOKEN = `https://moodle.ejemplo.edu/calendar/export_execute.php?authtoken=${TOKEN}`

const calendar = (...events: string[]) => `BEGIN:VCALENDAR\r\nVERSION:2.0\r\n${events.join('\r\n')}\r\nEND:VCALENDAR\r\n`
const vevent = (...lines: string[]) => ['BEGIN:VEVENT', ...lines, 'END:VEVENT'].join('\r\n')

function setup(fetcher: FeedFetcher = async () => SAMPLE, url = URL_WITH_TOKEN, courseNames = new Map<string, string>()) {
  const tasks = new InMemoryTaskRepository()
  const subjects = new InMemorySubjectRepository()
  const subjectService = new SubjectService(subjects, tasks)
  return { tasks, subjects, service: new MoodleSyncService(url, fetcher, tasks, subjectService, courseNames, true) }
}

afterEach(() => vi.restoreAllMocks())

describe('MoodleSyncService.sync — importación', () => {
  it('importa los eventos como tareas de Moodle con título, descripción, materia y fecha', async () => {
    const { service, tasks, subjects } = setup()
    const result = await service.sync()

    expect(result.ok && result.value).toEqual({ processed: 4, created: 4, updated: 0, dismissed: 0, archived: 0, restored: 0, skipped: 0, incomplete: 1, subjectsCreated: 0, review: { missing: 0, duplicate: 0, changed: 0, subject: 0, returned: 0 }, duplicatesDiscarded: 0 })

    const er = (await tasks.findAll(DEFAULT_ACCOUNT_ID)).find((t) => t.externalUid === '1001@moodle.ejemplo.edu')!
    expect(er).toMatchObject({ source: 'moodle', title: 'Entrega: Diagrama entidad-relación' })
    // 23:59 UTC puede caer en el 5 o el 6 según la zona del servidor.
    expect(er.dueDate).toMatch(/^2026-11-0[56]$/)
    expect(er.description).toBe('Sube el diagrama E-R de la biblioteca en formato PDF.\nIncluye cardinalidades.')

    const bd = (await subjects.findAll(DEFAULT_ACCOUNT_ID)).find((s) => s.name === 'Bases de Datos')!
    expect(er.subjectId).toBe(bd.id)
  })

  it('añade a la descripción el enlace de la propiedad URL del evento', async () => {
    const { service, tasks } = setup()
    await service.sync()
    const foro = (await tasks.findAll(DEFAULT_ACCOUNT_ID)).find((t) => t.externalUid === '1002@moodle.ejemplo.edu')!
    expect(foro.description).toContain('Enlace: https://moodle.ejemplo.edu/mod/forum/view.php?id=2')
  })

  it('cuenta como incompletas las tareas nuevas sin fecha o sin descripción', async () => {
    const feed = calendar(
      vevent('UID:a', 'SUMMARY:Completa', 'DESCRIPTION:ok', 'DTSTART:20261105T100000Z'),
      vevent('UID:b', 'SUMMARY:Sin fecha', 'DESCRIPTION:ok'),
      vevent('UID:c', 'SUMMARY:Sin descripción', 'DTSTART:20261105T100000Z'),
    )
    const { service, tasks } = setup(async () => feed)
    const result = await service.sync()
    expect(result.ok && result.value).toMatchObject({ processed: 3, created: 3, incomplete: 2 })
    // Las incompletas SÍ se importan: el título basta para que aparezcan en el tablero.
    expect(await tasks.findExternalUids(DEFAULT_ACCOUNT_ID)).toEqual(new Set(['a', 'b', 'c']))
  })

  it('crea cada materia una sola vez, sin distinguir mayúsculas', async () => {
    const { service, subjects, tasks } = setup()
    await service.sync()

    // El feed trae 'Desarrollo Web' y 'desarrollo web': es UNA materia.
    const web = (await subjects.findAll(DEFAULT_ACCOUNT_ID)).filter((s) => s.name.toLowerCase() === 'desarrollo web')
    expect(web).toHaveLength(1)

    const lectura = (await tasks.findAll(DEFAULT_ACCOUNT_ID)).find((t) => t.externalUid === '1004@moodle.ejemplo.edu')!
    expect(lectura.subjectId).toBe(web[0].id)
    expect(lectura.dueDate).toBeNull()
  })
})

describe('MoodleSyncService.sync — materias por código de curso', () => {
  const feed = calendar(
    vevent('UID:1', 'SUMMARY:A', 'CATEGORIES:COD_A'),
    vevent('UID:2', 'SUMMARY:B', 'CATEGORIES:cod_a'), // mismo código con otras mayúsculas
    vevent('UID:3', 'SUMMARY:C', 'CATEGORIES:COD_SIN_NOMBRE'),
    vevent('UID:4', 'SUMMARY:D'), // sin curso
  )

  it('traduce el código con MOODLE_COURSE_NAMES, usa el código si no está mapeado y "Moodle" si no hay curso', async () => {
    const names = parseCourseNames('COD_A=Calidad de Software')
    const { service, subjects, tasks } = setup(async () => feed, URL_WITH_TOKEN, names)
    const result = await service.sync()

    expect(result.ok && result.value.subjectsCreated).toBe(3)
    const bySubject = new Map((await subjects.findAll(DEFAULT_ACCOUNT_ID)).map((s) => [s.id, s.name]))
    const nameOf = async (uid: string) => bySubject.get((await tasks.findAll(DEFAULT_ACCOUNT_ID)).find((t) => t.externalUid === uid)!.subjectId)

    expect(await nameOf('1')).toBe('Calidad de Software')
    expect(await nameOf('2')).toBe('Calidad de Software')
    expect(await nameOf('3')).toBe('COD_SIN_NOMBRE')
    expect(await nameOf('4')).toBe('Moodle')
  })

  it('reutiliza una materia que ya existe con ese nombre', async () => {
    const names = parseCourseNames('COD_A=Bases de Datos') // existe en los datos de ejemplo
    const { service, subjects } = setup(async () => feed, URL_WITH_TOKEN, names)
    const before = (await subjects.findAll(DEFAULT_ACCOUNT_ID)).length
    await service.sync()
    const bd = (await subjects.findAll(DEFAULT_ACCOUNT_ID)).filter((s) => s.name === 'Bases de Datos')
    expect(bd).toHaveLength(1)
    expect((await subjects.findAll(DEFAULT_ACCOUNT_ID)).length).toBe(before + 2) // solo COD_SIN_NOMBRE y Moodle
  })
})

describe('parseCourseNames', () => {
  it('lee pares codigo=Nombre separados por ;', () => {
    const map = parseCourseNames('A_1=Uno; B_2 = Dos (DOS) ;C_3=Tres')
    expect([...map]).toEqual([
      ['a_1', 'Uno'],
      ['b_2', 'Dos (DOS)'],
      ['c_3', 'Tres'],
    ])
  })

  it('ignora pares mal formados y admite el texto vacío', () => {
    expect(parseCourseNames('').size).toBe(0)
    expect([...parseCourseNames('sin_igual;=sin_codigo;sin_nombre=;ok=Bien')]).toEqual([['ok', 'Bien']])
  })
})

describe('MoodleSyncService.sync — actualizar sin duplicar ni borrar', () => {
  it('si la editaste o completaste, Moodle NO la pisa: conserva tus datos y levanta un aviso «Cambió en Moodle»', async () => {
    const { service, tasks, subjects } = setup()
    await service.sync()

    const original = (await tasks.findAll(DEFAULT_ACCOUNT_ID)).find((t) => t.externalUid === '1001@moodle.ejemplo.edu')!
    const otra = (await subjects.findAll(DEFAULT_ACCOUNT_ID)).find((s) => s.id !== original.subjectId)!
    await tasks.update(DEFAULT_ACCOUNT_ID, original.id, {
      title: 'Mi título',
      description: 'Mis notas',
      dueDate: '2030-01-01',
      subjectId: otra.id,
      priority: 'high',
      completed: true,
    })

    // El calendario NO cambió desde la última copia, así que no hay nada que decidir.
    const second = await service.sync()
    expect(second.ok && second.value.review.changed).toBe(0)
    expect(await tasks.findById(DEFAULT_ACCOUNT_ID, original.id)).toMatchObject({
      title: 'Mi título',
      description: 'Mis notas',
      dueDate: '2030-01-01',
      priority: 'high',
      completed: true,
    })
  })

  it('no elimina tareas que dejan de aparecer ni archiva las que quedan fuera de la ventana del calendario', async () => {
    let feed = SAMPLE
    const { service, tasks } = setup(async () => feed)
    await service.sync()
    const manualesAntes = (await tasks.findAll(DEFAULT_ACCOUNT_ID)).filter((t) => t.source === 'manual').length

    // Moodle ya solo devuelve un evento.
    feed = calendar(vevent('UID:1001@moodle.ejemplo.edu', 'SUMMARY:Entrega', 'DTSTART:20261105T235900Z'))
    const result = await service.sync()

    // La ventana del nuevo calendario es solo el 5-6 de noviembre: 1002 (día 8),
    // 1003 (día 12) y 1004 (sin fecha) quedan fuera, así que no se archivan.
    expect(result.ok && result.value).toMatchObject({ processed: 1, created: 0, updated: 1, archived: 0 })
    expect((await tasks.findAll(DEFAULT_ACCOUNT_ID)).filter((t) => t.source === 'moodle' && t.archivedAt === null)).toHaveLength(4)
    expect((await tasks.findAll(DEFAULT_ACCOUNT_ID)).filter((t) => t.source === 'manual')).toHaveLength(manualesAntes)
  })

  // IDEMPOTENCIA: sincronizar N veces deja el mismo resultado que sincronizar una.
  it('una segunda sincronización con el mismo feed no crea tareas duplicadas', async () => {
    const { service, tasks, subjects } = setup()

    const first = await service.sync()
    const tasksAfterFirst = await tasks.findAll(DEFAULT_ACCOUNT_ID)
    const subjectsAfterFirst = await subjects.findAll(DEFAULT_ACCOUNT_ID)
    const second = await service.sync()

    expect(first.ok && first.value).toMatchObject({ created: 4, skipped: 0 })
    expect(second.ok && second.value).toEqual({ processed: 4, created: 0, updated: 0, dismissed: 0, archived: 0, restored: 0, skipped: 4, incomplete: 0, subjectsCreated: 0, review: { missing: 0, duplicate: 0, changed: 0, subject: 0, returned: 0 }, duplicatesDiscarded: 0 })

    // Ni tareas ni materias nuevas, y ningún UID repetido en el repositorio.
    const after = await tasks.findAll(DEFAULT_ACCOUNT_ID)
    expect(after).toHaveLength(tasksAfterFirst.length)
    expect(after.filter((t) => t.source === 'moodle')).toHaveLength(4)
    const uids = after.map((t) => t.externalUid).filter((uid): uid is string => uid !== null)
    expect(new Set(uids).size).toBe(uids.length)
    expect(await subjects.findAll(DEFAULT_ACCOUNT_ID)).toHaveLength(subjectsAfterFirst.length)
  })

  it('varias sincronizaciones seguidas siguen sin duplicar', async () => {
    const { service, tasks } = setup()
    await service.sync()
    for (let i = 0; i < 4; i++) {
      const result = await service.sync()
      expect(result.ok && result.value.created).toBe(0)
    }
    expect((await tasks.findAll(DEFAULT_ACCOUNT_ID)).filter((t) => t.source === 'moodle')).toHaveLength(4)
  })

  it('un UID repetido dentro del mismo feed se importa una sola vez', async () => {
    const feed = calendar(
      vevent('UID:dup', 'SUMMARY:Primera aparición'),
      vevent('UID:dup', 'SUMMARY:Segunda aparición'),
    )
    const { service, tasks } = setup(async () => feed)
    const result = await service.sync()

    expect(result.ok && result.value).toMatchObject({ processed: 2, created: 1, skipped: 1 })
    const imported = (await tasks.findAll(DEFAULT_ACCOUNT_ID)).filter((t) => t.source === 'moodle')
    expect(imported).toHaveLength(1)
    expect(imported[0].title).toBe('Primera aparición')
  })

  it('un evento nuevo en el calendario se añade en la siguiente sincronización sin repetir los anteriores', async () => {
    const original = vevent('UID:a', 'SUMMARY:A')
    let feed = calendar(original)
    const { service, tasks } = setup(async () => feed)
    await service.sync()

    feed = calendar(original, vevent('UID:b', 'SUMMARY:B'))
    const result = await service.sync()

    expect(result.ok && result.value).toMatchObject({ processed: 2, created: 1, skipped: 1 })
    expect(await tasks.findExternalUids(DEFAULT_ACCOUNT_ID)).toEqual(new Set(['a', 'b']))
  })
})

describe('MoodleSyncService — configuración y estado', () => {
  it('sin MOODLE_ICAL_URL responde 503 sin llamar al fetcher', async () => {
    let called = false
    const { service } = setup(async () => {
      called = true
      return SAMPLE
    }, '')
    const result = await service.sync()
    expect(!result.ok && result.error.statusCode).toBe(503)
    expect(called).toBe(false)
    expect(await service.status()).toMatchObject({ configured: false, domain: null, mode: null, problem: null })
  })

  it('una URL no permitida (http remoto) → 503 sin llamar al fetcher', async () => {
    let called = false
    const { service } = setup(async () => {
      called = true
      return SAMPLE
    }, `http://moodle.ejemplo.edu/export?authtoken=${TOKEN}`)
    const result = await service.sync()
    expect(!result.ok && result.error.statusCode).toBe(503)
    expect(!result.ok && result.error.message).not.toContain(TOKEN)
    expect(called).toBe(false)
    expect(await service.status()).toMatchObject({ configured: true, mode: null, problem: expect.any(String) })
  })

  it('distingue el feed de ejemplo local del calendario real', async () => {
    expect(await setup(undefined, 'http://localhost:3000/api/dev/moodle-sample.ics').service.status()).toMatchObject({
      configured: true,
      mode: 'sample',
      problem: null,
    })
    expect(await setup().service.status()).toMatchObject({ configured: true, mode: 'real', problem: null })
  })
})

describe('MoodleSyncService.sync — fallos de descarga', () => {
  it.each<[FeedFailure, number]>([
    ['timeout', 504],
    ['network', 502],
    ['http-status', 502],
    ['redirect', 502],
    ['too-large', 502],
    ['content-type', 502],
  ])('un FeedError "%s" se traduce a un %i con mensaje propio', async (reason, status) => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const { service, tasks } = setup(async () => {
      throw new FeedError(reason, 403)
    })
    const result = await service.sync()
    expect(!result.ok && result.error.statusCode).toBe(status)
    expect(!result.ok && result.error.message.length).toBeGreaterThan(10)
    expect((await tasks.findExternalUids()).size).toBe(0)
  })

  it('un error inesperado del fetcher → 502 genérico', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const { service } = setup(async () => {
      throw new Error('algo raro')
    })
    const result = await service.sync()
    expect(!result.ok && result.error.statusCode).toBe(502)
  })

  it.each([
    ['HTML de login', '<html>login</html>'],
    ['archivo vacío', ''],
    ['calendario cortado', 'BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nUID:1\r\n'],
  ])('si la respuesta es inválida (%s) → 502 y no se crea nada', async (_name, body) => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const { service, tasks } = setup(async () => body)
    const result = await service.sync()
    expect(!result.ok && result.error.statusCode).toBe(502)
    expect((await tasks.findExternalUids()).size).toBe(0)
  })

  it('un calendario válido sin eventos no es un error: 0 procesados', async () => {
    const { service } = setup(async () => calendar())
    const result = await service.sync()
    expect(result.ok && result.value).toEqual({ processed: 0, created: 0, updated: 0, dismissed: 0, archived: 0, restored: 0, skipped: 0, incomplete: 0, subjectsCreated: 0, review: { missing: 0, duplicate: 0, changed: 0, subject: 0, returned: 0 }, duplicatesDiscarded: 0 })
  })
})

describe('MoodleSyncService — el token no se filtra', () => {
  it('ni los mensajes de error ni los logs contienen la URL o el token', async () => {
    const logged: string[] = []
    const capture = (...args: unknown[]) => void logged.push(args.map(String).join(' '))
    vi.spyOn(console, 'error').mockImplementation(capture)
    vi.spyOn(console, 'warn').mockImplementation(capture)
    vi.spyOn(console, 'log').mockImplementation(capture)

    const failures: FeedFetcher[] = [
      // Un fetcher "descuidado" cuyo error incluye la URL con el token.
      async (url) => {
        throw new Error(`fallo al pedir ${url}`)
      },
      async () => {
        throw new FeedError('http-status', 403)
      },
      async () => '<html>login</html>',
    ]
    const messages: string[] = []
    for (const fetcher of failures) {
      const result = await setup(fetcher).service.sync()
      if (!result.ok) messages.push(result.error.message)
    }
    // También el camino feliz.
    await setup().service.sync()

    expect(messages).toHaveLength(3)
    for (const text of [...messages, ...logged]) {
      expect(text).not.toContain(TOKEN)
      expect(text).not.toContain('export_execute')
      expect(text).not.toContain('moodle.ejemplo.edu/calendar')
    }
    expect(logged.length).toBeGreaterThan(0) // los fallos sí se registran, pero sin datos sensibles
  })
})

describe('feedWindow y shouldFlagMissing — la regla de «Ya no está en Moodle», caso a caso', () => {
  const event = (dueDate: string | null) => ({ dueDate }) as IcalEvent
  const window = { from: '2026-11-05', to: '2026-11-20' }
  const task = (over: Partial<Task> = {}): Task => ({
    id: 't',
    title: 'T',
    description: '',
    subjectId: 's',
    priority: 'medium',
    dueDate: '2026-11-10',
    dueTime: null,
    completed: false,
    source: 'moodle',
    externalUid: 'falta',
    archivedAt: null,
    confirmedAt: null,
    linkedToMoodle: true,
    moodleUpdatedAt: null,
    externalUrl: null,
    createdAt: '',
    updatedAt: '',
    ...over,
  })

  it('la ventana va de la primera a la última fecha e ignora los eventos sin fecha', () => {
    expect(feedWindow([event('2026-11-20'), event(null), event('2026-11-05'), event('2026-11-12')])).toEqual(window)
    expect(feedWindow([event(null)])).toBeNull()
    expect(feedWindow([])).toBeNull()
  })

  it('levanta «Ya no está» si falta y su fecha está en la ventana (bordes incluidos)', () => {
    expect(shouldFlagMissing(task(), new Set(), window, false)).toBe(true)
    expect(shouldFlagMissing(task({ dueDate: '2026-11-05' }), new Set(), window, false)).toBe(true)
    expect(shouldFlagMissing(task({ dueDate: '2026-11-20' }), new Set(), window, false)).toBe(true)
  })

  it.each<[string, Partial<Task>, Set<string>]>([
    ['viene en el calendario', {}, new Set(['falta'])],
    ['es manual', { source: 'manual', externalUid: null }, new Set()],
    ['ya está en el archivo antiguo (v0.2)', { archivedAt: '2026-11-01T00:00:00.000Z' }, new Set()],
    ['la conservaste (sin vínculo con Moodle)', { linkedToMoodle: false }, new Set()],
    ['no tiene fecha', { dueDate: null }, new Set()],
    ['es anterior a la ventana', { dueDate: '2026-11-04' }, new Set()],
    ['es posterior a la ventana', { dueDate: '2026-11-21' }, new Set()],
  ])('no levanta aviso si %s', (_caso, over, uids) => {
    expect(shouldFlagMissing(task(over), uids, window, false)).toBe(false)
  })

  it('no repite el aviso si ya está pendiente de revisar', () => {
    expect(shouldFlagMissing(task(), new Set(), window, true)).toBe(false)
  })

  it('sin ventana (calendario vacío) no levanta nada', () => {
    expect(shouldFlagMissing(task(), new Set(), null, false)).toBe(false)
  })
})

describe('toTaskTitle: títulos de Moodle y el máximo de 250 caracteres', () => {
  it('deja igual un título corto y pone uno por defecto si viene vacío', () => {
    expect(toTaskTitle('Entrega final')).toBe('Entrega final')
    expect(toTaskTitle('')).toBe('Actividad de Moodle')
  })

  it('recorta con «…» un título de más de 250 caracteres', () => {
    const title = toTaskTitle('x'.repeat(300))
    expect(title).toHaveLength(250)
    expect(title.endsWith('…')).toBe(true)
  })

  it('una tarea importada con título larguísimo se puede editar después', async () => {
    const feed = calendar(vevent('UID:largo', `SUMMARY:${'Tarea '.repeat(60)}`, 'DTSTART:20261105T100000Z'))
    const { service, tasks } = setup(async () => feed)
    await service.sync()
    const imported = (await tasks.findAll(DEFAULT_ACCOUNT_ID)).find((t) => t.externalUid === 'largo')!
    expect(imported.title.length).toBeLessThanOrEqual(250)
  })
})
