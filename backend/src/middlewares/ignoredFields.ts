// =============================================================================
// middlewares/ignoredFields.ts — Avisar de los campos que el servidor ignoró (CP-009)
// =============================================================================
// Si el cuerpo trae un campo que la API no conoce (p. ej. `dueDat` por una errata), el servidor
// lo DESCARTA y procesa la petición igual: no deja de funcionar. Pero antes lo hacía en silencio
// y el cliente creía que `dueDat` se había guardado. Ahora la respuesta incluye la cabecera
//     X-Ignored-Fields: dueDat, isAdmin, reminderDelivery.extra
// para que el cliente (o la persona que prueba la API) pueda avisar. Los extras anidados usan
// `objeto.campo`. Si no sobra nada, no hay cabecera.
// La petición NO se rechaza ni se cambia: solo se añade información.
// -----------------------------------------------------------------------------

import type { RequestHandler } from 'express'
import type { z } from 'zod'

export const IGNORED_FIELDS_HEADER = 'X-Ignored-Fields'
const MAX_LISTED = 20
const MAX_NAME_LENGTH = 40

// Nombres de campo que el esquema conoce.
export function knownFields(schema: z.ZodObject): Set<string> {
  return new Set(Object.keys(schema.shape))
}

// Los nombres vienen del cliente: se limpian para que no puedan inyectar nada en una cabecera.
export function sanitizeFieldName(name: string): string {
  return name.replace(/[^A-Za-z0-9_.-]/g, '?').slice(0, MAX_NAME_LENGTH)
}

export function ignoredFieldsOf(body: unknown, known: Set<string>): string[] {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return []
  return Object.keys(body as Record<string, unknown>).filter((key) => !known.has(key))
}

<<<<<<< HEAD
// Objetos anidados: por cada campo de primer nivel, una función que dice qué campos conoce SU valor.
export type NestedFields = Record<string, (value: unknown) => Set<string> | undefined>

export function ignoredFieldsDeep(body: unknown, known: Set<string>, nested: NestedFields = {}): string[] {
  const ignored = ignoredFieldsOf(body, known)
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return ignored
  for (const [field, knownOf] of Object.entries(nested)) {
    const value = (body as Record<string, unknown>)[field]
    const inner = knownOf(value)
    if (inner) for (const key of ignoredFieldsOf(value, inner)) ignored.push(`${field}.${key}`)
=======
export type NestedKnownFields = Readonly<
  Record<string, (value: Record<string, unknown>) => readonly string[]>
>

export function ignoredFieldsOfNested(
  body: unknown,
  known: Set<string>,
  nestedKnownFields: NestedKnownFields,
): string[] {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return []
  const record = body as Record<string, unknown>
  const ignored = ignoredFieldsOf(body, known)
  for (const [parent, getNestedKnown] of Object.entries(nestedKnownFields)) {
    const value = record[parent]
    if (!known.has(parent) || typeof value !== 'object' || value === null || Array.isArray(value)) continue
    const nestedValue = value as Record<string, unknown>
    const nested = new Set(getNestedKnown(nestedValue))
    for (const key of Object.keys(nestedValue)) {
      if (!nested.has(key)) ignored.push(`${parent}.${key}`)
    }
>>>>>>> develop
  }
  return ignored
}

<<<<<<< HEAD
export function reportIgnoredFields(schema: z.ZodObject, nested: NestedFields = {}): RequestHandler {
  const known = knownFields(schema)
  return (req, res, next) => {
    const ignored = ignoredFieldsDeep(req.body, known, nested)
=======
export function reportIgnoredFields(schema: z.ZodObject, nestedKnownFields: NestedKnownFields = {}): RequestHandler {
  const known = knownFields(schema)
  return (req, res, next) => {
    const ignored = ignoredFieldsOfNested(req.body, known, nestedKnownFields)
>>>>>>> develop
    if (ignored.length > 0) {
      const listed = ignored.slice(0, MAX_LISTED).map(sanitizeFieldName)
      res.setHeader(IGNORED_FIELDS_HEADER, listed.join(', ') + (ignored.length > MAX_LISTED ? ', ...' : ''))
    }
    next()
  }
}
