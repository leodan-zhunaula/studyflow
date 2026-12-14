// =============================================================================
// middlewares/queryGuard.ts — Lista blanca de parámetros de consulta (CP-003)
// =============================================================================
// Antes, la API IGNORABA lo que no entendía: `GET /api/tasks?completed=foo`
// respondía 200 como si fuera `completed=false`, y `?compelted=true` (con una
// errata) devolvía TODAS las tareas sin avisar. El cliente creía haber
// filtrado y no era así. Decisión de Leo (2026-12-14): ante valores raros o
// fuera de lo que espera la API, responder 400 «petición inválida».
//
// Este middleware se pone en CADA ruta con la lista de parámetros que admite:
//   router.get('/', allowQuery('subjectId', 'completed', 'priority'), ...)
//   router.get('/:id', allowQuery(), ...)   // no admite ninguno
// y rechaza con 400:
//   - un parámetro que no está en la lista (erratas, intentos de sondeo);
//   - un parámetro repetido (?completed=true&completed=false) o con forma de
//     objeto (?priority[x]=1), que Express convierte en array u objeto. Los
//     controladores esperan SIEMPRE un texto.
// Los VALORES concretos (true/false, prioridad, id) los valida cada
// controlador, que es quien sabe qué significan.
// -----------------------------------------------------------------------------

import type { RequestHandler } from 'express'

// Forma de un id en una consulta: letras, números, guion y guion bajo, hasta 64.
// Cubre los UUID de PostgreSQL y los ids cortos de las pruebas en memoria
// ('web', 'task-1'), y deja fuera espacios, comillas, barras o textos enormes.
export const QUERY_ID_FORMAT = /^[A-Za-z0-9_-]{1,64}$/

export function allowQuery(...allowed: string[]): RequestHandler {
  const permitted = new Set(allowed)
  return (req, res, next) => {
    for (const [name, value] of Object.entries(req.query)) {
      if (!permitted.has(name)) {
        const hint = allowed.length > 0 ? ` Admitidos: ${allowed.join(', ')}.` : ' Esta ruta no admite ninguno.'
        res.status(400).json({ error: `Parámetro de consulta no admitido: '${name.slice(0, 40)}'.${hint}` })
        return
      }
      if (typeof value !== 'string') {
        res.status(400).json({ error: `El parámetro '${name}' debe aparecer una sola vez y ser un texto.` })
        return
      }
    }
    next()
  }
}
