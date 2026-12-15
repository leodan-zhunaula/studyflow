// =============================================================================
// schemas/common.ts — Piezas comunes de la validación con Zod
// =============================================================================
// Zod es una librería que describe la FORMA que debe tener un dato («esquema») y la
// comprueba en tiempo de ejecución. Los tipos de TypeScript desaparecen al compilar y no
// protegen contra lo que llega por HTTP; un esquema Zod sí. Cada esquema de esta carpeta
// valida solo la FORMA y los TIPOS de lo que envía el cliente. Las reglas de negocio
// («la materia existe», «el título es obligatorio al crear») siguen en los servicios.
// -----------------------------------------------------------------------------

import { z } from 'zod'
import { ValidationError } from '../errors/AppError.js'
import { err, ok, type Result } from '../shared/result.js'

export const BODY_NOT_OBJECT = 'El cuerpo de la solicitud debe ser un objeto JSON.'

// Texto de un campo cualquiera que se puede equivocar de tipo.
export const text = (message: string) => z.string({ error: message })

// «Uno de estos valores». No usamos z.enum porque nuestras listas son `T[]` y no tuplas.
export function oneOf<T extends string>(list: readonly T[], message: string) {
  return z.custom<T>((value) => typeof value === 'string' && (list as readonly string[]).includes(value), { error: message })
}

// ¿Qué hacer con un campo desconocido del cuerpo (p. ej. `{ "isAdmin": true }`)?
//  - Por defecto se DESCARTA en silencio: es la decisión de producto vigente (auditoría O-08,
//    contrato § 1) y ningún campo interno se puede fijar desde fuera (asignación masiva).
//  - Con REJECT_UNKNOWN_FIELDS=true se RECHAZA con 400. Es más estricto, pero cambia el contrato:
//    está propuesto en CHANGE_PROPOSALS.md (CP-009) y se activa solo si Leo lo aprueba.
export const REJECT_UNKNOWN_FIELDS = process.env.REJECT_UNKNOWN_FIELDS === 'true'

export const strictBody = <T extends z.ZodRawShape>(shape: T, reject: boolean = REJECT_UNKNOWN_FIELDS) =>
  reject ? z.strictObject(shape) : z.object(shape)

interface ParseOptions {
  // Incluir `field` (el nombre del campo) en el error 400. Ajustes, cursos y revisión ya lo hacían.
  withField?: boolean
}

// Valida `data` con el esquema y devuelve un Result: el mismo estilo que los servicios.
export function parseWith<S extends z.ZodType>(schema: S, data: unknown, options: ParseOptions = {}): Result<z.output<S>, ValidationError> {
  if (typeof data !== 'object' || data === null || Array.isArray(data)) {
    return err(new ValidationError(BODY_NOT_OBJECT))
  }
  const parsed = schema.safeParse(data)
  if (parsed.success) return ok(parsed.data)
  // Con varios errores devolvemos el PRIMERO (el orden lo marca el orden de los campos del esquema).
  const issue = parsed.error.issues[0]
  if (issue.code === 'unrecognized_keys') {
    // Anidados: «reminderDelivery.extra». El `field` es el campo de primer nivel (como el resto de errores anidados).
    const prefix = issue.path.length > 0 ? `${issue.path.join('.')}.` : ''
    const keys = issue.keys.map((k) => `'${prefix}${k}'`).join(', ')
    const field = typeof issue.path[0] === 'string' ? issue.path[0] : issue.keys[0]
    return err(new ValidationError(`Campos no permitidos: ${keys}.`, options.withField ? field : undefined))
  }
  const field = options.withField && typeof issue.path[0] === 'string' ? issue.path[0] : undefined
  return err(new ValidationError(issue.message, field))
}
