// DEMO: documentos ficticios (pantalla 05). No existe API de documentos todavía.
export type DemoDocStatus = 'ready' | 'processing' | 'error'

export interface DemoDocument {
  id: string
  title: string
  subject: string
  subjectDot: string // clase de color del punto de la materia
  pages: number
  sizeMb: string
  uploaded: string
  status: DemoDocStatus
  detail?: string // texto de apoyo del estado «procesando» o «error»
}

export const DEMO_DOCUMENTS: DemoDocument[] = [
  { id: 'd1', title: 'Tema 3 — Capa de transporte.pdf', subject: 'Redes', subjectDot: 'bg-subject-blue-dot', pages: 30, sizeMb: '2,4', uploaded: '8 dic', status: 'ready' },
  { id: 'd2', title: 'Tema 4 — Capa de red.pdf', subject: 'Redes', subjectDot: 'bg-subject-blue-dot', pages: 30, sizeMb: '2,4', uploaded: '8 dic', status: 'ready' },
  { id: 'd3', title: 'Guía de laboratorio Wireshark.pdf', subject: 'Redes', subjectDot: 'bg-subject-blue-dot', pages: 30, sizeMb: '2,4', uploaded: '8 dic', status: 'processing', detail: 'Extrayendo texto… 12 de 30 págs' },
  { id: 'd4', title: 'Normalización 1FN–3FN.pdf', subject: 'Bases de datos', subjectDot: 'bg-subject-indigo-dot', pages: 30, sizeMb: '2,4', uploaded: '8 dic', status: 'ready' },
  { id: 'd5', title: 'Examen 2024 escaneado.pdf', subject: 'Bases de datos', subjectDot: 'bg-subject-indigo-dot', pages: 30, sizeMb: '2,4', uploaded: '8 dic', status: 'error', detail: 'No se pudo leer el PDF (¿está escaneado?)' },
]
