import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { InMemorySubjectRepository } from '../repositories/subject.repository.js'
import { InMemoryTaskRepository } from '../repositories/task.repository.js'
import { SubjectService } from './subject.service.js'
import { MoodleSyncService, type FeedFetcher } from './moodle.service.js'

const SAMPLE = readFileSync(new URL('../../fixtures/moodle-sample.ics', import.meta.url), 'utf-8')
const URL_WITH_TOKEN = 'https://moodle.ejemplo.edu/calendar/export_execute.php?authtoken=SECRETO123'

function setup(fetcher: FeedFetcher = async () => SAMPLE, url = URL_WITH_TOKEN) {
  const tasks = new InMemoryTaskRepository()
  const subjects = new InMemorySubjectRepository()
  const subjectService = new SubjectService(subjects, tasks)
  return { tasks, subjects, service: new MoodleSyncService(url, fetcher, tasks, subjectService) }
}

describe('MoodleSyncService.sync', () => {
  it('importa los eventos como tareas de Moodle con título, descripción, materia y fecha', async () => {
    const { service, tasks, subjects } = setup()
    const result = await service.sync()

    expect(result.ok).toBe(true)
    if (result.ok) expect(result.value.created).toBe(4)

    const er = (await tasks.findAll()).find((t) => t.externalUid === '1001@moodle.ejemplo.edu')!
    expect(er).toMatchObject({ source: 'moodle', title: 'Entrega: Diagrama entidad-relación' })
    // 23:59 UTC puede caer en el 5 o el 6 según la zona del servidor.
    expect(er.dueDate).toMatch(/^2026-11-0[56]$/)
    expect(er.description).toBe('Sube el diagrama E-R de la biblioteca en formato PDF.\nIncluye cardinalidades.')

    const bd = (await subjects.findAll()).find((s) => s.name === 'Bases de Datos')!
    expect(er.subjectId).toBe(bd.id)
  })

  it('crea cada materia una sola vez, sin distinguir mayúsculas', async () => {
    const { service, subjects, tasks } = setup()
    await service.sync()

    // El feed trae 'Desarrollo Web' y 'desarrollo web': es UNA materia.
    const web = (await subjects.findAll()).filter((s) => s.name.toLowerCase() === 'desarrollo web')
    expect(web).toHaveLength(1)

    const lectura = (await tasks.findAll()).find((t) => t.externalUid === '1004@moodle.ejemplo.edu')!
    expect(lectura.subjectId).toBe(web[0].id)
    expect(lectura.dueDate).toBeNull()
  })

  it('sin MOODLE_ICAL_URL responde 503 sin llamar al fetcher', async () => {
    let called = false
    const { service } = setup(async () => {
      called = true
      return SAMPLE
    }, '')
    const result = await service.sync()
    expect(!result.ok && result.error.statusCode).toBe(503)
    expect(called).toBe(false)
  })

  it('si la descarga falla devuelve 502 y el mensaje NO contiene el token', async () => {
    const { service } = setup(async (url) => {
      throw new Error(`fallo al pedir ${url}`)
    })
    const result = await service.sync()
    expect(!result.ok && result.error.statusCode).toBe(502)
    expect(!result.ok && result.error.message).not.toContain('SECRETO123')
  })

  it('si la respuesta no es un calendario devuelve 502', async () => {
    const { service } = setup(async () => '<html>login</html>')
    const result = await service.sync()
    expect(!result.ok && result.error.statusCode).toBe(502)
  })

  // PARTE DE LEO (hito Moodle): escribe aquí la prueba de idempotencia.
  // Idea: llamar a sync() dos veces con el mismo feed y comprobar que la
  // segunda devuelve { created: 0, skipped: 4, subjectsCreated: 0 } y que en el
  // repositorio no hay tareas duplicadas.
  it.todo('una segunda sincronización con el mismo feed no crea tareas duplicadas')
})
