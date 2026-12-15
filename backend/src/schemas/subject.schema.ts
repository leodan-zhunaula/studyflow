// schemas/subject.schema.ts — Forma del cuerpo de POST /api/subjects y PUT /api/subjects/:id
import { VALID_SUBJECT_COLORS } from '../types/index.js'
import { oneOf, strictBody, text } from './common.js'

export const subjectBodySchema = strictBody({
  name: text("El campo 'name' debe ser texto.").optional(),
  // Un texto que no sea un color de la paleta recibe el mensaje de «color inválido».
  color: text("El campo 'color' debe ser texto.")
    .pipe(oneOf(VALID_SUBJECT_COLORS, `El color debe ser uno de: ${VALID_SUBJECT_COLORS.join(', ')}.`))
    .optional(),
})
