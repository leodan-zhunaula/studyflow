// DEMO: conversación ficticia del Asistente IA (pantalla 06). No existe API del asistente.
export interface DemoCitation {
  n: number
  document: string
  page: number
}

export interface DemoMessage {
  id: string
  role: 'user' | 'assistant'
  text: string
  citations?: DemoCitation[]
  // «Sin evidencia en tus documentos»: la IA avisa de que no respalda su respuesta.
  noEvidence?: boolean
}

export const DEMO_MESSAGES: DemoMessage[] = [
  { id: 'm1', role: 'user', text: '¿Qué diferencia hay entre TCP y UDP?' },
  {
    id: 'm2',
    role: 'assistant',
    text: 'TCP es orientado a conexión y garantiza la entrega en orden mediante confirmaciones (ACK) [1]. UDP no establece conexión ni reenvía paquetes perdidos, por eso tiene menos latencia [2].',
    citations: [
      { n: 1, document: 'Tema 3 — Capa de transporte.pdf', page: 14 },
      { n: 2, document: 'Tema 3 — Capa de transporte.pdf', page: 21 },
    ],
  },
  { id: 'm3', role: 'user', text: '¿Y cómo se calcula el RTT en Wi-Fi 7?' },
  {
    id: 'm4',
    role: 'assistant',
    noEvidence: true,
    text: 'No encuentro esa información en los PDFs de Redes. Puedo responder con conocimiento general, pero no estará respaldado por tu material.',
  },
]

export const DEMO_SOURCES = [
  { id: 's1', title: 'Tema 3 — Capa de transporte.pdf', detail: '30 págs', enabled: true, ready: true },
  { id: 's2', title: 'Tema 4 — Capa de red.pdf', detail: '26 págs', enabled: true, ready: true },
  { id: 's3', title: 'Guía de laboratorio Wireshark.pdf', detail: 'Procesando…', enabled: false, ready: false },
]

export const DEMO_HOW_IT_WORKS = [
  'Busca los fragmentos más parecidos a tu pregunta.',
  'Responde usando solo esos fragmentos.',
  'Cita documento y página en cada afirmación.',
  'Si no hay evidencia, te lo dice.',
]
