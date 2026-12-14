import { useMemo, useState } from 'react'
import { DEMO_DOCUMENTS, type DemoDocStatus, type DemoDocument } from '../../demo/documents'
import { DemoNotice } from '../DemoNotice'
import { Icon } from '../Icon'
import { pillClass, PILL_TONE, surfaceCompactFieldClass, surfaceFieldClass } from '../ui'

// =============================================================================
// DocumentsPage — Documentos (pantalla 05, fuera del MVP)
// =============================================================================
// Pantalla diseñada con datos de ejemplo: no hay API de documentos. Lo que sí funciona
// aquí es lo que no necesita servidor: buscar, filtrar por materia y estado y abrir el
// menú de cada fila. Subir un PDF muestra el aviso de que aún no está disponible.
// -----------------------------------------------------------------------------

const STATUS_LABEL: Record<DemoDocStatus, { text: string; tone: string; dot: string }> = {
  ready: { text: 'Listo para preguntar', tone: PILL_TONE.neutral, dot: 'bg-status-success' },
  processing: { text: 'Procesando', tone: PILL_TONE.neutral, dot: 'bg-status-warning' },
  error: { text: 'Error', tone: PILL_TONE.neutral, dot: 'bg-status-danger' },
}

function DocumentRow({ doc }: { doc: DemoDocument }) {
  const status = STATUS_LABEL[doc.status]
  return (
    <li className="flex items-center gap-4 rounded-lg border border-border-subtle bg-bg-surface px-4 py-3">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-accent-soft text-accent-text">
        <Icon name="file" className="size-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-label-strong text-text-primary truncate">{doc.title}</p>
        {doc.status === 'ready' ? (
          <p className="text-body-small text-text-secondary">
            {doc.pages} págs · {doc.sizeMb} MB · subido el {doc.uploaded}
          </p>
        ) : (
          <p className={`text-body-small ${doc.status === 'error' ? 'text-status-danger-text' : 'text-text-secondary'}`}>{doc.detail}</p>
        )}
      </div>
      <span className={`hidden sm:inline-flex ${pillClass} ${PILL_TONE.neutral}`}>
        <span className={`size-1.5 rounded-full ${doc.subjectDot}`} />
        {doc.subject}
      </span>
      <span className={`hidden sm:inline-flex ${pillClass} ${status.tone}`}>
        <span className={`size-1.5 rounded-full ${status.dot}`} />
        {status.text}
      </span>
      <button type="button" className="inline-flex size-9 md:size-7 items-center justify-center rounded-full text-text-secondary hover:bg-bg-surface-hover" aria-label={`Más acciones para ${doc.title}`}>
        <Icon name="more" />
      </button>
    </li>
  )
}

export function DocumentsPage({ uploadHint, onUpload }: { uploadHint: boolean; onUpload: () => void }) {
  const [query, setQuery] = useState('')
  const [subject, setSubject] = useState('all')
  const [status, setStatus] = useState<'all' | DemoDocStatus>('all')

  const subjects = useMemo(() => [...new Set(DEMO_DOCUMENTS.map((d) => d.subject))], [])
  const visible = DEMO_DOCUMENTS.filter(
    (d) => (subject === 'all' || d.subject === subject) && (status === 'all' || d.status === status) && d.title.toLowerCase().includes(query.trim().toLowerCase()),
  )

  return (
    <section className="space-y-6 sf-fade-in" aria-label="Documentos">
      <DemoNotice>La subida y el procesado de PDF llegarán con el hito de documentos; hoy solo se muestra el diseño.</DemoNotice>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative w-full sm:w-80">
          <label htmlFor="doc-search" className="sr-only">Buscar en tus documentos</label>
          <input id="doc-search" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar en tus documentos…" className={`${surfaceFieldClass} rounded-full pl-9`} />
          <Icon name="search" className="absolute left-3.5 top-1/2 size-3.5 -translate-y-1/2 text-text-muted pointer-events-none" />
        </div>
        <label htmlFor="doc-subject" className="sr-only">Filtrar por materia</label>
        <select id="doc-subject" value={subject} onChange={(e) => setSubject(e.target.value)} className={surfaceCompactFieldClass}>
          <option value="all">Materia: Todas</option>
          {subjects.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <label htmlFor="doc-status" className="sr-only">Filtrar por estado</label>
        <select id="doc-status" value={status} onChange={(e) => setStatus(e.target.value as 'all' | DemoDocStatus)} className={surfaceCompactFieldClass}>
          <option value="all">Estado: Todos</option>
          <option value="ready">Estado: Listo</option>
          <option value="processing">Estado: Procesando</option>
          <option value="error">Estado: Error</option>
        </select>
      </div>

      <button
        type="button"
        onClick={onUpload}
        className="w-full rounded-lg border border-dashed border-border-strong bg-bg-surface px-6 py-8 text-center hover:bg-bg-surface-hover transition-colors"
      >
        <span className="mx-auto mb-3 flex size-10 items-center justify-center rounded-full bg-accent-soft text-accent-text">
          <Icon name="upload" className="size-5" />
        </span>
        <span className="block text-label-strong text-text-primary">Arrastra un PDF aquí o haz clic para elegirlo</span>
        <span className="mt-1.5 block text-body-small text-text-secondary">Se guardará en la materia que elijas. Máx. 20 MB. Los PDF escaneados (imágenes) no se pueden leer.</span>
      </button>
      {uploadHint && (
        <p role="status" className="sf-fade-in text-body-small text-status-warning-text">Próximamente: aún no se pueden subir documentos.</p>
      )}

      {visible.length === 0 ? (
        <p className="py-10 text-center text-body-small text-text-muted">Ningún documento coincide con tu búsqueda.</p>
      ) : (
        subjects.map((name) => {
          const docs = visible.filter((d) => d.subject === name)
          if (docs.length === 0) return null
          return (
            <div key={name} className="space-y-3">
              <h3 className="flex items-center gap-2 text-label-strong text-text-primary">
                <span className={`size-2.5 rounded-full ${docs[0].subjectDot}`} />
                {name}
                <span className="text-badge text-text-muted">{docs.length} {docs.length === 1 ? 'documento' : 'documentos'}</span>
              </h3>
              <ul className="space-y-2">{docs.map((d) => <DocumentRow key={d.id} doc={d} />)}</ul>
            </div>
          )
        })
      )}
    </section>
  )
}
