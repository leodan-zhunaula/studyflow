// Pruebas de los esquemas Zod (schemas/). Comprueban FORMA y TIPOS; las reglas de negocio se
// prueban en los servicios. Los mensajes son los del contrato: no deben cambiar.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { parseWith } from './common.js'
import { courseRuleSchema, reviewResolveSchema } from './moodle.schema.js'
import { settingsUpdateSchema } from './settings.schema.js'
import { subjectBodySchema } from './subject.schema.js'
import { taskBodySchema } from './task.schema.js'

const msg = (r: ReturnType<typeof parseWith>) => (r.ok ? null : r.error.message)
const field = (r: ReturnType<typeof parseWith>) => (r.ok ? null : r.error.field)

describe('parseWith · cuerpo', () => {
  it.each([[null], ['texto'], [5], [[]], [[1]]])('rechaza un cuerpo que no es un objeto: %j', (body) => {
    expect(msg(parseWith(taskBodySchema, body))).toBe('El cuerpo de la solicitud debe ser un objeto JSON.')
  })
  it('un objeto vacío es válido (los obligatorios los decide el servicio)', () => {
    expect(parseWith(taskBodySchema, {}).ok).toBe(true)
  })
})

describe('taskBodySchema', () => {
  it('acepta un cuerpo completo y válido', () => {
    const r = parseWith(taskBodySchema, { title: 'a', description: '', subjectId: null, priority: 'high', completed: true, dueDate: '2026-02-28', dueTime: '23:59' })
    expect(r.ok).toBe(true)
  })
  it.each([
    [{ title: 123 }, "El campo 'title' debe ser texto."],
    [{ description: {} }, "El campo 'description' debe ser texto."],
    [{ subjectId: 5 }, "El campo 'subjectId' debe ser texto o null (sin materia)."],
    [{ priority: 'urgent' }, 'Prioridad inválida. Debe ser una de: low, medium, high'],
    [{ priority: 1 }, 'Prioridad inválida. Debe ser una de: low, medium, high'],
    [{ completed: 'sí' }, "El campo 'completed' debe ser true o false."],
    [{ dueDate: '2026-02-31' }, "El campo 'dueDate' debe ser una fecha válida con formato AAAA-MM-DD."],
    [{ dueDate: 20260101 }, "El campo 'dueDate' debe ser una fecha válida con formato AAAA-MM-DD."],
    [{ dueTime: '24:00' }, "El campo 'dueTime' debe ser una hora válida con formato HH:MM (00:00 a 23:59)."],
    [{ dueTime: '12:60' }, "El campo 'dueTime' debe ser una hora válida con formato HH:MM (00:00 a 23:59)."],
    [{ dueTime: 1030 }, "El campo 'dueTime' debe ser una hora válida con formato HH:MM (00:00 a 23:59)."],
  ])('rechaza %j', (body, message) => {
    expect(msg(parseWith(taskBodySchema, body))).toBe(message)
  })
  it.each([[null], ['']])('dueDate y dueTime admiten %j («sin valor»)', (empty) => {
    expect(parseWith(taskBodySchema, { dueDate: empty, dueTime: empty }).ok).toBe(true)
  })
  it('con varios errores sale primero el de título (orden de los campos)', () => {
    expect(msg(parseWith(taskBodySchema, { dueDate: 'x', title: 1 }))).toBe("El campo 'title' debe ser texto.")
  })
  it('no añade `field` a los errores de tareas (como antes)', () => {
    expect(field(parseWith(taskBodySchema, { title: 1 }))).toBeUndefined()
  })
  it('los campos desconocidos se descartan por defecto', () => {
    const r = parseWith(taskBodySchema, { title: 'a', isAdmin: true })
    expect(r.ok && r.value).toEqual({ title: 'a' })
  })
})

describe('subjectBodySchema', () => {
  it('acepta nombre y color de la paleta', () => {
    expect(parseWith(subjectBodySchema, { name: 'Álgebra', color: 'blue' }).ok).toBe(true)
  })
  it('rechaza nombre o color de tipo incorrecto y color fuera de la paleta', () => {
    expect(msg(parseWith(subjectBodySchema, { name: 7 }))).toBe("El campo 'name' debe ser texto.")
    expect(msg(parseWith(subjectBodySchema, { color: 7 }))).toBe("El campo 'color' debe ser texto.")
    expect(msg(parseWith(subjectBodySchema, { color: 'fucsia' }))).toMatch(/^El color debe ser uno de: /)
  })
})

describe('settingsUpdateSchema', () => {
  const ok = (body: unknown) => parseWith(settingsUpdateSchema, body, { withField: true })
  it('acepta una actualización parcial y recorta el texto de la universidad', () => {
    const r = ok({ syncOnOpen: false, university: '  UTM  ', timezone: 'America/Guayaquil', autoDeleteDays: null })
    expect(r.ok && r.value).toEqual({ syncOnOpen: false, university: 'UTM', timezone: 'America/Guayaquil', autoDeleteDays: null })
  })
  it.each([
    [{ syncOnOpen: 'si' }, 'syncOnOpen'],
    [{ missingTaskMode: 'x' }, 'missingTaskMode'],
    [{ autoDeleteDays: 2 }, 'autoDeleteDays'],
    [{ autoDeleteDays: 5.5 }, 'autoDeleteDays'],
    [{ autoDeleteDays: '5' }, 'autoDeleteDays'],
    [{ defaultPriority: 'x' }, 'defaultPriority'],
    [{ timeFormat: '13h' }, 'timeFormat'],
    [{ timezone: 'Marte/Olimpo' }, 'timezone'],
    [{ timezone: '' }, 'timezone'],
    [{ weekStartsOn: 'friday' }, 'weekStartsOn'],
    [{ university: 5 }, 'university'],
    [{ notificationChannel: 'sms' }, 'notificationChannel'],
    [{ reminderOffsets: [] }, 'reminderOffsets'],
    [{ reminderOffsets: 'x' }, 'reminderOffsets'],
    [{ reminderOffsets: [10, -1] }, 'reminderOffsets'],
    [{ reminderOffsets: [1.5] }, 'reminderOffsets'],
    [{ reminderDelivery: 'x' }, 'reminderDelivery'],
    [{ reminderDelivery: { mode: 'otro' } }, 'reminderDelivery'],
    [{ reminderDelivery: { mode: 'fixedTime', time: '25:00' } }, 'reminderDelivery'],
    [{ reminderDelivery: { mode: 'window', from: '10:00', to: '09:00' } }, 'reminderDelivery'],
    [{ reminderDelivery: { mode: 'window', from: '10:00', to: '10:00' } }, 'reminderDelivery'],
  ])('rechaza %j y señala el campo «%s»', (body, f) => {
    const r = ok(body)
    expect(r.ok).toBe(false)
    expect(field(r)).toBe(f)
  })
  it('acepta las dos formas de entrega', () => {
    expect(ok({ reminderDelivery: { mode: 'fixedTime', time: '08:00' } }).ok).toBe(true)
    expect(ok({ reminderDelivery: { mode: 'window', from: '08:00', to: '20:00' } }).ok).toBe(true)
  })
  it('descarta campos desconocidos anidados en modo permisivo', () => {
    const r = ok({ reminderDelivery: { mode: 'fixedTime', time: '08:00', extra: true } })
    expect(r.ok && r.value).toEqual({ reminderDelivery: { mode: 'fixedTime', time: '08:00' } })
  })
})

describe('settings.reminderDelivery · campos desconocidos ANIDADOS (CP-009)', () => {
  const FIXED = { mode: 'fixedTime', time: '09:00', extra: 'x' }
  const WINDOW = { mode: 'window', from: '08:00', to: '20:00', extra: 'x' }

  it('por defecto se descartan: no hay 400 y el valor validado sale limpio', () => {
    const fixed = parseWith(settingsUpdateSchema, { reminderDelivery: FIXED }, { withField: true })
    expect(fixed.ok && fixed.value.reminderDelivery).toEqual({ mode: 'fixedTime', time: '09:00' })
    const win = parseWith(settingsUpdateSchema, { reminderDelivery: WINDOW }, { withField: true })
    expect(win.ok && win.value.reminderDelivery).toEqual({ mode: 'window', from: '08:00', to: '20:00' })
  })

  it('un error real dentro de reminderDelivery sigue siendo 400 aunque haya campos de más', () => {
    const r = parseWith(settingsUpdateSchema, { reminderDelivery: { mode: 'fixedTime', time: '25:00', extra: 1 } }, { withField: true })
    expect(r.ok).toBe(false)
    expect(field(r)).toBe('reminderDelivery')
  })

  it('con REJECT_UNKNOWN_FIELDS=true se rechazan con 400 y se nombra la ruta completa', async () => {
    vi.stubEnv('REJECT_UNKNOWN_FIELDS', 'true')
    vi.resetModules()
    const common = await import('./common.js')
    const settings = await import('./settings.schema.js')
    for (const body of [FIXED, WINDOW]) {
      const r = common.parseWith(settings.settingsUpdateSchema, { reminderDelivery: body }, { withField: true })
      expect(r.ok).toBe(false)
      if (!r.ok) {
        expect(r.error.statusCode).toBe(400)
        expect(r.error.message).toBe("Campos no permitidos: 'reminderDelivery.extra'.")
        expect(r.error.field).toBe('reminderDelivery')
      }
    }
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    vi.resetModules()
  })
})

describe('courseRuleSchema y reviewResolveSchema', () => {
  it('la regla de curso exige policy y subjectId (null = «Sin materia»)', () => {
    expect(parseWith(courseRuleSchema, { policy: 'assign', subjectId: null }).ok).toBe(true)
    expect(msg(parseWith(courseRuleSchema, { subjectId: null }))).toBe('policy debe ser uno de: assign, recreate.')
    expect(msg(parseWith(courseRuleSchema, { policy: 'assign' }))).toMatch(/^subjectId debe ser el id/)
    expect(msg(parseWith(courseRuleSchema, { policy: 'assign', subjectId: 3 }))).toMatch(/^subjectId debe ser el id/)
  })
  it('resolver acepta solo textos', () => {
    expect(parseWith(reviewResolveSchema, { action: 'keepOne', keepTaskId: 'abc' }).ok).toBe(true)
    expect(field(parseWith(reviewResolveSchema, { action: 'rename', name: 5 }, { withField: true }))).toBe('name')
  })
})

describe('modo estricto (REJECT_UNKNOWN_FIELDS=true, CP-009)', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.resetModules()
  })
  it('rechaza los campos desconocidos con 400 y nombra el campo', async () => {
    vi.stubEnv('REJECT_UNKNOWN_FIELDS', 'true')
    vi.resetModules()
    const common = await import('./common.js')
    const task = await import('./task.schema.js')
    const r = common.parseWith(task.taskBodySchema, { title: 'a', isAdmin: true, userId: 'x' }, { withField: true })
    expect(r.ok).toBe(false)
    if (!r.ok) {
      expect(r.error.message).toBe("Campos no permitidos: 'isAdmin', 'userId'.")
      expect(r.error.field).toBe('isAdmin')
      expect(r.error.statusCode).toBe(400)
    }
  })
  it('rechaza los campos desconocidos anidados en modo estricto', async () => {
    vi.stubEnv('REJECT_UNKNOWN_FIELDS', 'true')
    vi.resetModules()
    const common = await import('./common.js')
    const settings = await import('./settings.schema.js')
    const r = common.parseWith(
      settings.settingsUpdateSchema,
      { reminderDelivery: { mode: 'fixedTime', time: '08:00', extra: true } },
      { withField: true },
    )
    expect(r.ok).toBe(false)
    if (!r.ok) {
      expect(r.error.message).toBe('Campos no permitidos: \'reminderDelivery.extra\'.')
      expect(r.error.statusCode).toBe(400)
    }
  })
})
