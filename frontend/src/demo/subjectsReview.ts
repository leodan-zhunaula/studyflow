// DEMO: avisos de materias de Moodle (pantalla 25). El backend aún no genera el tipo `subject`
// ni expone `/moodle/courses` (hito 4, segunda parte). La forma sigue lo descrito en el contrato § 3.6
// y en la bitácora (acciones previstas: rename, merge, keepSeparate).
export interface DemoNewSubject {
  kind: 'new'
  id: string
  courseCode: string
  tasks: number
  suggestedName: string
}

export interface DemoSimilarSubject {
  kind: 'similar'
  id: string
  moodleName: string
  courseCode: string
  similarity: number
  existingName: string
  existingDot: string
}

export type DemoSubjectNotice = DemoNewSubject | DemoSimilarSubject

export const DEMO_SUBJECT_NOTICES: DemoSubjectNotice[] = [
  { kind: 'new', id: 'sn1', courseCode: '03110287_0311714', tasks: 4, suggestedName: 'Sistemas operativos' },
  { kind: 'similar', id: 'sn2', moodleName: 'Redes de computadoras', courseCode: 'REDES-301', similarity: 91, existingName: 'Redes', existingDot: 'bg-subject-blue-dot' },
]
