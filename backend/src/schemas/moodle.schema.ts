// schemas/moodle.schema.ts — Cuerpos de la conexión con Moodle, las reglas de curso y la revisión
import { z } from 'zod'
import { VALID_COURSE_POLICIES } from '../types/index.js'
import { oneOf, strictBody, text } from './common.js'

// PUT /api/moodle/connection  y  POST /api/moodle/test-connection (url opcional: usa la guardada).
// El texto de «URL no válida» lo decide el servicio (comprueba esquema, host y SSRF).
export const moodleConnectionSchema = strictBody({
  // Tipo y vacío los comprueba el servicio con el texto de ayuda de la conexión.
  url: z.unknown().optional(),
})

// PUT /api/moodle/courses/:code. `subjectId: null` = «Sin materia»; omitirlo es un error.
export const courseRuleSchema = strictBody({
  policy: oneOf(VALID_COURSE_POLICIES, `policy debe ser uno de: ${VALID_COURSE_POLICIES.join(', ')}.`),
  subjectId: z
    .string({ error: 'subjectId debe ser el id de una materia o null («Sin materia»).' })
    .nullable(),
})

// POST /api/review/:id/resolve. Cada acción usa solo algunos campos; cuáles valen para cada
// tipo de aviso lo comprueba el servicio (ACTIONS) con su propio mensaje.
export const reviewResolveSchema = strictBody({
  action: text("El campo 'action' debe ser texto.").optional(),
  keepTaskId: text("El campo 'keepTaskId' debe ser texto.").optional(),
  name: text("El campo 'name' debe ser texto.").optional(),
  intoSubjectId: text("El campo 'intoSubjectId' debe ser texto.").optional(),
})
