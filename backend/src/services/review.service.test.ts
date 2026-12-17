// =============================================================================
// review.service.test.ts — Caja BLANCA: ReviewService y CourseService
// =============================================================================
// «Caja blanca» = se conoce el código y se prueba cada rama interna llamando al
// servicio DIRECTAMENTE (sin HTTP), con repositorios en memoria y un reloj
// inyectado. Cubre lo que desde HTTP es difícil de provocar: elementos cuyo
// recurso desapareció entre el aviso y la decisión, bordes exactos del plazo de
// borrado automático y cada validación de cada acción.
// -----------------------------------------------------------------------------

import { beforeEach, describe, expect, it } from 'vitest'
import { InMemoryCourseRepository } from '../repositories/course.repository.js'
import { InMemoryReviewRepository } from '../repositories/review.repository.js'
import { InMemorySettingsRepository } from '../repositories/settings.repository.js'
import { InMemorySubjectRepository } from '../repositories/subject.repository.js'
import { InMemoryTaskRepository } from '../repositories/task.repository.js'
import type { Task } from '../types/index.js'
import { CourseService } from './course.service.js'
import { ReviewService } from './review.service.js'

const USER = 'u1'
const OTHER = 'u2'
const T0 = new Date('2026-11-01T12:00:00.000Z')
const DAY = 24 * 60 * 60 * 1000

function setup() {
  const clock = { now: T0 }
  const review = new InMemoryReviewRepository()
  const tasks = new InMemoryTaskRepository(USER)
  const subjects = new InMemorySubjectRepository(USER)
  const settings = new InMemorySettingsRepository()
  const courses = new InMemoryCourseRepository()
  const service = new ReviewService(review, tasks, subjects, settings, () => clock.now, courses)
  const courseService = new CourseService(courses, subjects)

  const task = async (over: Partial<Task> = {}): Promise<Task> =>
    tasks.create(USER, {
      id: `t-${Math.random().toString(36).slice(2, 8)}`,
      title: 'Tarea',
      description: '',
      subjectId: null,
      priority: 'medium',
      dueDate: '2026-11-20',
      dueTime: null,
      completed: false,
      source: 'moodle',
      externalUid: `uid-${Math.random().toString(36).slice(2, 8)}`,
      confirmedAt: null,
      reminders: null,
      reminderAt: null,
      completedAt: null,
      linkedToMoodle: true,
      moodleUpdatedAt: null,
      externalUrl: null,
      createdAt: T0.toISOString(),
      updatedAt: T0.toISOString(),
      ...over,
    })
  return { clock, review, tasks, subjects, settings, courses, service, courseService, task }
}

describe('ReviewService.list y counts', () => {
  let s: ReturnType<typeof setup>
  beforeEach(() => {
    s = setup()
  })

  it('sin avisos: lista vacía y contadores en cero', async () => {
    expect(await s.service.list(undefined, USER)).toEqual({ ok: true, value: [] })
    expect(await s.service.counts(USER)).toEqual({ total: 0, byType: { missing: 0, duplicate: 0, changed: 0, subject: 0 } })
  })

  it('«volvió a Moodle» cuenta dentro de «Ya no está» y el total suma las cuatro subpestañas', async () => {
    const t = await s.task()
    await s.review.create(USER, { type: 'missing', taskId: t.id })
    await s.review.create(USER, { type: 'returned', taskId: t.id })
    await s.review.create(USER, { type: 'duplicate', taskId: t.id, otherTaskId: t.id, similarity: 90 })
    await s.review.create(USER, { type: 'changed', taskId: t.id, changes: [] })
    await s.review.create(USER, { type: 'subject', subjectId: 'web', courseCode: 'C' })
    expect(await s.service.counts(USER)).toEqual({ total: 5, byType: { missing: 2, duplicate: 1, changed: 1, subject: 1 } })
  })

  it('los resueltos no cuentan ni se listan; los de otra cuenta tampoco', async () => {
    const t = await s.task()
    const a = await s.review.create(USER, { type: 'missing', taskId: t.id })
    await s.review.create(OTHER, { type: 'missing', taskId: 'x' })
    await s.review.resolve(USER, a.id, 'keep', T0.toISOString())
    expect((await s.service.counts(USER)).total).toBe(0)
    expect(await s.service.list(undefined, USER)).toEqual({ ok: true, value: [] })
  })

  it('el filtro type valida su valor: desconocido, repetido o de otro tipo → 400 con field', async () => {
    for (const bad of ['raro', ['missing', 'changed'], 5, {}]) {
      const res = await s.service.list(bad, USER)
      expect(res.ok).toBe(false)
      if (!res.ok) expect(res.error).toMatchObject({ statusCode: 400, field: 'type' })
    }
  })

  it('los avisos salen del más antiguo al más reciente, sin campos internos', async () => {
    const t = await s.task()
    await s.review.create(USER, { type: 'changed', taskId: t.id, createdAt: '2026-11-03T00:00:00.000Z', moodleFields: { title: 'x', description: '', dueDate: null, dueTime: null, subjectId: null, externalUrl: null } })
    await s.review.create(USER, { type: 'missing', taskId: t.id, createdAt: '2026-11-01T00:00:00.000Z' })
    const res = await s.service.list(undefined, USER)
    expect(res.ok && res.value.map((i) => i.type)).toEqual(['missing', 'changed'])
    expect(res.ok && res.value.every((i) => !('moodleFields' in i) && !('resolvedAt' in i) && !('resolution' in i))).toBe(true)
  })
})

describe('ReviewService.purgeExpired (borrado automático)', () => {
  let s: ReturnType<typeof setup>
  beforeEach(() => {
    s = setup()
  })

  const missing = async (createdAt = T0.toISOString()) => {
    const t = await s.task()
    const item = await s.review.create(USER, { type: 'missing', taskId: t.id, createdAt })
    return { t, item }
  }

  it('modo «mantener» (por defecto): nunca borra', async () => {
    await missing()
    s.clock.now = new Date(T0.getTime() + 999 * DAY)
    expect(await s.service.purgeExpired(USER)).toBe(0)
  })

  it('autoDelete sin días no es posible (lo impide SettingsService); aun así no borra', async () => {
    await s.settings.upsert(USER, { missingTaskMode: 'autoDelete', autoDeleteDays: null })
    await missing()
    s.clock.now = new Date(T0.getTime() + 999 * DAY)
    expect(await s.service.purgeExpired(USER)).toBe(0)
  })

  it('el borde exacto: 1 ms antes de N días no borra; a los N días justos sí', async () => {
    await s.settings.upsert(USER, { missingTaskMode: 'autoDelete', autoDeleteDays: 3 })
    const { t } = await missing()
    s.clock.now = new Date(T0.getTime() + 3 * DAY - 1)
    expect(await s.service.purgeExpired(USER)).toBe(0)
    expect(await s.tasks.findById(USER, t.id)).not.toBeNull()
    s.clock.now = new Date(T0.getTime() + 3 * DAY)
    expect(await s.service.purgeExpired(USER)).toBe(1)
    expect(await s.tasks.findById(USER, t.id)).toBeNull()
  })

  it('deja la lápida del UID y es idempotente: una segunda llamada no borra nada más', async () => {
    await s.settings.upsert(USER, { missingTaskMode: 'autoDelete', autoDeleteDays: 3 })
    const { t } = await missing()
    s.clock.now = new Date(T0.getTime() + 4 * DAY)
    await s.service.purgeExpired(USER)
    expect((await s.tasks.findDismissedUids(USER)).has(t.externalUid as string)).toBe(true)
    expect(await s.service.purgeExpired(USER)).toBe(0)
  })

  it('solo borra los vencidos: un aviso reciente sobrevive y el plazo cuenta desde SU createdAt', async () => {
    await s.settings.upsert(USER, { missingTaskMode: 'autoDelete', autoDeleteDays: 3 })
    const old = await missing(T0.toISOString())
    const recent = await missing(new Date(T0.getTime() + 2 * DAY).toISOString())
    s.clock.now = new Date(T0.getTime() + 3 * DAY)
    expect(await s.service.purgeExpired(USER)).toBe(1)
    expect(await s.tasks.findById(USER, old.t.id)).toBeNull()
    expect(await s.tasks.findById(USER, recent.t.id)).not.toBeNull()
  })

  it('nunca toca duplicados, cambios, materias ni «volvió», por viejos que sean', async () => {
    await s.settings.upsert(USER, { missingTaskMode: 'autoDelete', autoDeleteDays: 3 })
    const t = await s.task()
    for (const type of ['duplicate', 'changed', 'subject', 'returned'] as const) {
      await s.review.create(USER, { type, taskId: t.id, createdAt: T0.toISOString() })
    }
    s.clock.now = new Date(T0.getTime() + 400 * DAY)
    expect(await s.service.purgeExpired(USER)).toBe(0)
    expect((await s.service.counts(USER)).total).toBe(4)
  })

  it('no borra tareas de otra cuenta aunque el plazo haya vencido', async () => {
    await s.settings.upsert(USER, { missingTaskMode: 'autoDelete', autoDeleteDays: 3 })
    await missing()
    s.clock.now = new Date(T0.getTime() + 5 * DAY)
    expect(await s.service.purgeExpired(OTHER)).toBe(0)
    expect((await s.service.counts(USER)).byType.missing).toBe(1)
  })

  it('autoDeleteAt solo aparece en los «missing» y solo con ese modo', async () => {
    const { item } = await missing()
    let listed = await s.service.list('missing', USER)
    expect(listed.ok && listed.value[0].autoDeleteAt).toBeNull()
    await s.settings.upsert(USER, { missingTaskMode: 'autoDelete', autoDeleteDays: 5 })
    listed = await s.service.list('missing', USER)
    expect(listed.ok && listed.value[0]).toMatchObject({ id: item.id, autoDeleteAt: new Date(T0.getTime() + 5 * DAY).toISOString() })
  })
})

describe('ReviewService.resolve — validaciones y ramas internas', () => {
  let s: ReturnType<typeof setup>
  beforeEach(() => {
    s = setup()
  })

  const fail = async (id: string, body: unknown, status: number, field?: string) => {
    const res = await s.service.resolve(id, body, USER)
    expect(res.ok).toBe(false)
    if (!res.ok) {
      expect(res.error.statusCode).toBe(status)
      if (field) expect(res.error.field).toBe(field)
    }
  }

  it('el cuerpo debe ser un objeto', async () => {
    for (const body of [null, 'texto', 5, [1], undefined]) await fail('x', body, 400)
  })

  it('id inexistente → 404; de otra cuenta → 404', async () => {
    await fail('no-existe', { action: 'keep' }, 404)
    const t = await s.task()
    const other = await s.review.create(OTHER, { type: 'missing', taskId: t.id })
    await fail(other.id, { action: 'keep' }, 404)
  })

  it('acción ausente, de otro tipo o no textual → 400 con field action', async () => {
    const t = await s.task()
    const item = await s.review.create(USER, { type: 'missing', taskId: t.id })
    for (const action of [undefined, 5, 'keepBoth', 'acceptMoodle', 'relink', 'rename', '']) {
      await fail(item.id, { action }, 400, 'action')
    }
    expect((await s.review.findById(USER, item.id))?.resolvedAt).toBeNull() // sigue abierto
  })

  it('si la tarea desapareció entre el aviso y la decisión → 409 y el aviso queda abierto', async () => {
    const t = await s.task()
    const item = await s.review.create(USER, { type: 'missing', taskId: t.id })
    await s.tasks.delete(USER, t.id)
    await fail(item.id, { action: 'keep' }, 409)
    expect((await s.review.findById(USER, item.id))?.resolvedAt).toBeNull()
  })

  it('resolver dos veces: la segunda → 409 (y no vuelve a ejecutar el efecto)', async () => {
    const t = await s.task()
    const item = await s.review.create(USER, { type: 'missing', taskId: t.id })
    expect((await s.service.resolve(item.id, { action: 'keep' }, USER)).ok).toBe(true)
    await s.tasks.update(USER, t.id, { linkedToMoodle: true })
    await fail(item.id, { action: 'keep' }, 409)
    expect((await s.tasks.findById(USER, t.id))?.linkedToMoodle).toBe(true) // el 2.º no la volvió a desvincular
  })

  it('keep: desvincula, conserva el UID y anota cuándo (confirmedAt = «keptAt»)', async () => {
    const t = await s.task({ externalUid: 'uid-fijo' })
    const item = await s.review.create(USER, { type: 'missing', taskId: t.id })
    s.clock.now = new Date(T0.getTime() + 1000)
    const res = await s.service.resolve(item.id, { action: 'keep' }, USER)
    expect(res.ok && res.value.task).toMatchObject({ linkedToMoodle: false, externalUid: 'uid-fijo', source: 'moodle', confirmedAt: s.clock.now.toISOString() })
  })

  it('discard: borra y deja lápida; devuelve task null', async () => {
    const t = await s.task({ externalUid: 'uid-descartada' })
    const item = await s.review.create(USER, { type: 'missing', taskId: t.id })
    const res = await s.service.resolve(item.id, { action: 'discard' }, USER)
    expect(res.ok && res.value.task).toBeNull()
    expect(await s.tasks.findById(USER, t.id)).toBeNull()
    expect((await s.tasks.findDismissedUids(USER)).has('uid-descartada')).toBe(true)
  })

  describe('duplicate · keepOne', () => {
    const pair = async () => {
      const a = await s.task({ source: 'manual', externalUid: null, linkedToMoodle: false, title: 'Mía' })
      const b = await s.task({ externalUid: 'uid-moodle', title: 'De Moodle' })
      const item = await s.review.create(USER, { type: 'duplicate', taskId: b.id, otherTaskId: a.id, similarity: 91 })
      return { a, b, item }
    }

    it('exige keepTaskId y que sea una de las dos', async () => {
      const { item } = await pair()
      await fail(item.id, { action: 'keepOne' }, 400, 'keepTaskId')
      await fail(item.id, { action: 'keepOne', keepTaskId: 7 }, 400, 'keepTaskId')
      await fail(item.id, { action: 'keepOne', keepTaskId: 'otra' }, 400, 'keepTaskId')
    })

    it('quedarme con la mía borra la de Moodle (con lápida)', async () => {
      const { a, b, item } = await pair()
      const res = await s.service.resolve(item.id, { action: 'keepOne', keepTaskId: a.id }, USER)
      expect(res.ok && res.value.task?.id).toBe(a.id)
      expect(await s.tasks.findById(USER, b.id)).toBeNull()
      expect((await s.tasks.findDismissedUids(USER)).has('uid-moodle')).toBe(true)
    })

    it('quedarme con la de Moodle borra la mía (manual: sin lápida)', async () => {
      const { a, b, item } = await pair()
      await s.service.resolve(item.id, { action: 'keepOne', keepTaskId: b.id }, USER)
      expect(await s.tasks.findById(USER, a.id)).toBeNull()
      expect((await s.tasks.findDismissedUids(USER)).size).toBe(0)
    })

    it('keepBoth no toca ninguna', async () => {
      const { a, b, item } = await pair()
      expect((await s.service.resolve(item.id, { action: 'keepBoth' }, USER)).ok).toBe(true)
      expect(await s.tasks.findById(USER, a.id)).not.toBeNull()
      expect(await s.tasks.findById(USER, b.id)).not.toBeNull()
    })

    it('si la otra tarea ya no existe → 409 al quedarme con ella', async () => {
      const { a, item } = await pair()
      await s.tasks.delete(USER, a.id)
      await fail(item.id, { action: 'keepOne', keepTaskId: a.id }, 409)
    })
  })

  describe('changed', () => {
    const changedItem = async (changes: Array<{ field: 'title' | 'description' | 'dueDate' | 'dueTime' | 'subjectId'; before: string | null; after: string | null }>, over: Partial<Task> = {}) => {
      const t = await s.task({ title: 'Mi título', dueDate: '2026-11-20', dueTime: '10:00', ...over })
      const item = await s.review.create(USER, { type: 'changed', taskId: t.id, changes })
      return { t, item }
    }

    it('acceptMoodle aplica cada campo y marca moodleUpdatedAt', async () => {
      const { t, item } = await changedItem([
        { field: 'title', before: 'Mi título', after: 'De Moodle' },
        { field: 'description', before: '', after: 'Nueva' },
        { field: 'dueDate', before: '2026-11-20', after: '2026-11-25' },
      ])
      s.clock.now = new Date(T0.getTime() + 5000)
      const res = await s.service.resolve(item.id, { action: 'acceptMoodle' }, USER)
      expect(res.ok && res.value.task).toMatchObject({ id: t.id, title: 'De Moodle', description: 'Nueva', dueDate: '2026-11-25', moodleUpdatedAt: s.clock.now.toISOString() })
    })

    it('acceptMoodle con dueDate null borra también la hora (el CHECK de la BD lo exige)', async () => {
      const { item } = await changedItem([{ field: 'dueDate', before: '2026-11-20', after: null }])
      const res = await s.service.resolve(item.id, { action: 'acceptMoodle' }, USER)
      expect(res.ok && res.value.task).toMatchObject({ dueDate: null, dueTime: null })
    })

    it('acceptMoodle con una materia que ya no existe deja la tarea «Sin materia»', async () => {
      const { item } = await changedItem([{ field: 'subjectId', before: null, after: 'materia-borrada' }])
      const res = await s.service.resolve(item.id, { action: 'acceptMoodle' }, USER)
      expect(res.ok && res.value.task?.subjectId).toBeNull()
    })

    it('acceptMoodle con una materia que sí existe la asigna', async () => {
      const { item } = await changedItem([{ field: 'subjectId', before: null, after: 'web' }])
      const res = await s.service.resolve(item.id, { action: 'acceptMoodle' }, USER)
      expect(res.ok && res.value.task?.subjectId).toBe('web')
    })

    it('keepMine no cambia la tarea', async () => {
      const { t, item } = await changedItem([{ field: 'title', before: 'Mi título', after: 'De Moodle' }])
      const res = await s.service.resolve(item.id, { action: 'keepMine' }, USER)
      expect(res.ok && res.value.task).toMatchObject({ id: t.id, title: 'Mi título' })
    })

    it('un campo desconocido dentro de changes se ignora (defensa ante datos viejos)', async () => {
      const { item } = await changedItem([{ field: 'priority' as never, before: 'low', after: 'high' }])
      const res = await s.service.resolve(item.id, { action: 'acceptMoodle' }, USER)
      expect(res.ok && res.value.task?.priority).toBe('medium')
    })
  })

  describe('returned · relink', () => {
    it('copia lo que Moodle mandó y vuelve a vincular', async () => {
      const t = await s.task({ linkedToMoodle: false, title: 'Vieja' })
      const item = await s.review.create(USER, {
        type: 'returned',
        taskId: t.id,
        moodleFields: { title: 'Nueva de Moodle', description: 'd', dueDate: '2026-12-01', dueTime: null, subjectId: 'web', externalUrl: 'https://aula/x' },
      })
      const res = await s.service.resolve(item.id, { action: 'relink' }, USER)
      expect(res.ok && res.value.task).toMatchObject({ linkedToMoodle: true, title: 'Nueva de Moodle', dueDate: '2026-12-01', subjectId: 'web', externalUrl: 'https://aula/x' })
      expect((await s.tasks.findMoodleSnapshots(USER)).get(t.id)).toMatchObject({ title: 'Nueva de Moodle', subjectId: 'web' })
    })

    it('si la materia que mandó Moodle ya no existe, queda «Sin materia»', async () => {
      const t = await s.task({ linkedToMoodle: false })
      const item = await s.review.create(USER, {
        type: 'returned',
        taskId: t.id,
        moodleFields: { title: 'T', description: '', dueDate: null, dueTime: '09:00', subjectId: 'borrada', externalUrl: null },
      })
      const res = await s.service.resolve(item.id, { action: 'relink' }, USER)
      expect(res.ok && res.value.task).toMatchObject({ subjectId: null, dueDate: null, dueTime: null }) // hora sin fecha no se guarda
    })

    it('sin moodleFields solo vuelve a vincular', async () => {
      const t = await s.task({ linkedToMoodle: false, title: 'Intacta' })
      const item = await s.review.create(USER, { type: 'returned', taskId: t.id })
      const res = await s.service.resolve(item.id, { action: 'relink' }, USER)
      expect(res.ok && res.value.task).toMatchObject({ linkedToMoodle: true, title: 'Intacta' })
    })
  })

  describe('subject', () => {
    const subjectItem = async () => {
      const subject = await s.subjects.create(USER, { id: 'nueva', name: '0311_X', color: 'blue', moodleCourseCode: '0311_X' })
      const item = await s.review.create(USER, { type: 'subject', subjectId: subject.id, courseCode: '0311_X' })
      return { subject, item }
    }

    it('sin acción válida: 400; una materia que ya no existe → 409', async () => {
      const { subject, item } = await subjectItem()
      await fail(item.id, { action: 'discard' }, 400, 'action')
      await s.subjects.delete(USER, subject.id)
      await fail(item.id, { action: 'keepSeparate' }, 409)
    })

    it('rename recorta el nombre; vacío, solo espacios o ausente → 400; repetido sin distinguir mayúsculas → 409', async () => {
      const { subject, item } = await subjectItem()
      for (const name of [undefined, '', '   ', 5]) await fail(item.id, { action: 'rename', name }, 400, 'name')
      await fail(item.id, { action: 'rename', name: 'DESARROLLO WEB' }, 409)
      await s.service.resolve(item.id, { action: 'rename', name: '  Sistemas  ' }, USER)
      expect((await s.subjects.findById(USER, subject.id))?.name).toBe('Sistemas')
    })

    it('merge: valida el destino, mueve tareas, guarda la regla de curso y borra la materia', async () => {
      const { subject, item } = await subjectItem()
      const t = await s.task({ subjectId: subject.id })
      await fail(item.id, { action: 'merge' }, 400, 'intoSubjectId')
      await fail(item.id, { action: 'merge', intoSubjectId: subject.id }, 400, 'intoSubjectId')
      await fail(item.id, { action: 'merge', intoSubjectId: 'no-existe' }, 400, 'intoSubjectId')

      const res = await s.service.resolve(item.id, { action: 'merge', intoSubjectId: 'web' }, USER)
      expect(res.ok).toBe(true)
      expect((await s.tasks.findById(USER, t.id))?.subjectId).toBe('web')
      expect(await s.subjects.findById(USER, subject.id)).toBeNull()
      expect(await s.courses.find(USER, '0311_X')).toEqual({ code: '0311_X', subjectId: 'web', policy: 'assign' })
    })

    it('importedTaskCount cuenta las tareas de esa materia', async () => {
      const { subject } = await subjectItem()
      await s.task({ subjectId: subject.id })
      await s.task({ subjectId: subject.id })
      await s.task({ subjectId: 'web' })
      const res = await s.service.list('subject', USER)
      expect(res.ok && res.value[0].importedTaskCount).toBe(2)
    })
  })
})

describe('CourseService.put — validaciones internas', () => {
  let s: ReturnType<typeof setup>
  beforeEach(() => {
    s = setup()
  })

  it('recorta el código y no distingue mayúsculas al reemplazar', async () => {
    await s.courseService.put('  ABC  ', { subjectId: null, policy: 'assign' }, USER)
    const res = await s.courseService.put('abc', { subjectId: 'web', policy: 'recreate' }, USER)
    expect(res.ok && res.value).toEqual({ code: 'abc', subjectId: 'web', policy: 'recreate' })
    const list = await s.courseService.list(USER)
    expect(list.ok && list.value).toHaveLength(1)
  })

  it.each<[unknown, unknown]>([
    [undefined, { subjectId: null, policy: 'assign' }],
    ['', { subjectId: null, policy: 'assign' }],
    ['   ', { subjectId: null, policy: 'assign' }],
    ['x'.repeat(201), { subjectId: null, policy: 'assign' }],
    ['con\u0000nulo', { subjectId: null, policy: 'assign' }],
    ['ok', null],
    ['ok', []],
    ['ok', { subjectId: null, policy: 'otra' }],
    ['ok', { subjectId: undefined, policy: 'assign' }],
    ['ok', { subjectId: 5, policy: 'assign' }],
    ['ok', { subjectId: 'nadie', policy: 'assign' }],
  ])('entrada inválida (%j, %j) → 400 y no guarda nada', async (code, body) => {
    const res = await s.courseService.put(code, body, USER)
    expect(res.ok).toBe(false)
    if (!res.ok) expect(res.error.statusCode).toBe(400)
    const list = await s.courseService.list(USER)
    expect(list.ok && list.value).toEqual([])
  })

  it('el código de 200 caracteres justos es válido', async () => {
    expect((await s.courseService.put('x'.repeat(200), { subjectId: null, policy: 'assign' }, USER)).ok).toBe(true)
  })

  it('una materia de otra cuenta no vale', async () => {
    await s.subjects.create(OTHER, { id: 'ajena', name: 'Ajena', color: 'blue', moodleCourseCode: null })
    const res = await s.courseService.put('c', { subjectId: 'ajena', policy: 'assign' }, USER)
    expect(res.ok).toBe(false)
  })
})
