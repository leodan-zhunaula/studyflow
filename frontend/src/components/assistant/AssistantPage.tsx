import { useState } from 'react'
import { DEMO_HOW_IT_WORKS, DEMO_MESSAGES, DEMO_SOURCES, type DemoMessage } from '../../demo/assistant'
import { DemoNotice } from '../DemoNotice'
import { Icon } from '../Icon'
import { primaryButtonClass } from '../ui'

// =============================================================================
// AssistantPage — Asistente IA (pantalla 06, fuera del MVP)
// =============================================================================
// Conversación de ejemplo. Al enviar una pregunta se añade una respuesta «Sin evidencia»
// ficticia, para poder ver cómo se comporta el chat; no hay modelo ni API detrás.
// -----------------------------------------------------------------------------

function Bubble({ message }: { message: DemoMessage }) {
  if (message.role === 'user') {
    return (
      <div className="flex items-start justify-end gap-3">
        <p className="max-w-[80%] rounded-lg bg-accent-strong px-4 py-2.5 text-body text-text-on-accent">{message.text}</p>
        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-bg-surface-hover text-count text-text-secondary">LE</span>
      </div>
    )
  }
  return (
    <div className="flex items-start gap-3">
      <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent-text">
        <Icon name="sparkles" />
      </span>
      <div className={`max-w-[85%] space-y-2.5 rounded-lg border bg-bg-surface px-4 py-3 ${message.noEvidence ? 'border-status-warning-strong' : 'border-border-subtle'}`}>
        {message.noEvidence && (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-status-warning-soft px-2 py-0.5 text-badge text-status-warning-text">
            <Icon name="warning" className="size-3" /> Sin evidencia en tus documentos
          </span>
        )}
        <p className="text-body text-text-primary">{message.text}</p>
        {message.citations?.map((c) => (
          <span key={c.n} className="mr-2 inline-flex items-center gap-1.5 rounded-sm border border-border-subtle bg-bg-app px-2 py-1 text-badge text-text-secondary">
            <span className="flex size-4 items-center justify-center rounded-xs bg-accent-soft text-accent-text">{c.n}</span>
            <Icon name="file" className="size-3" />
            {c.document} · pág. {c.page}
          </span>
        ))}
      </div>
    </div>
  )
}

export function AssistantPage() {
  const [messages, setMessages] = useState<DemoMessage[]>(DEMO_MESSAGES)
  const [text, setText] = useState('')
  const [sources, setSources] = useState(DEMO_SOURCES)
  const [thinking, setThinking] = useState(false)

  function send() {
    const question = text.trim()
    if (!question || thinking) return
    setMessages((m) => [...m, { id: `u${m.length}`, role: 'user', text: question }])
    setText('')
    setThinking(true)
    // Respuesta ficticia tras una pausa corta, para ver también el estado «pensando».
    window.setTimeout(() => {
      setMessages((m) => [
        ...m,
        { id: `a${m.length}`, role: 'assistant', noEvidence: true, text: 'Esta es una respuesta de ejemplo: el asistente real llegará con el hito de documentos e IA.' },
      ])
      setThinking(false)
    }, 900)
  }

  return (
    <section className="sf-fade-in space-y-4" aria-label="Asistente IA">
      <DemoNotice>La conversación es ficticia: aún no hay API del asistente.</DemoNotice>
      <div className="grid gap-4 xl:grid-cols-[1fr_320px]">
        <div className="flex min-h-[560px] flex-col rounded-lg border border-border-subtle bg-bg-surface p-5">
          <div className="flex-1 space-y-5" role="log" aria-live="polite" aria-label="Conversación">
            {messages.map((m) => <Bubble key={m.id} message={m} />)}
            {thinking && (
              <div className="flex items-center gap-3" role="status">
                <span className="flex size-8 items-center justify-center rounded-full bg-accent-soft text-accent-text"><Icon name="sparkles" /></span>
                <span className="skeleton h-4 w-40 rounded-full" />
                <span className="sr-only">Pensando…</span>
              </div>
            )}
          </div>
          <form
            className="mt-5"
            onSubmit={(e) => {
              e.preventDefault()
              send()
            }}
          >
            <div className="flex items-center gap-3 rounded-full border border-border-field bg-bg-input py-1.5 pl-4 pr-1.5 focus-within:border-accent-default">
              <label htmlFor="assistant-input" className="sr-only">Pregunta sobre tus PDFs de Redes</label>
              <input id="assistant-input" value={text} onChange={(e) => setText(e.target.value)} placeholder="Pregunta sobre tus PDFs de Redes…" className="min-w-0 flex-1 bg-transparent text-body text-text-primary placeholder:text-text-muted outline-none" />
              <button type="submit" disabled={!text.trim() || thinking} className={primaryButtonClass}>
                <Icon name="send" />
                Enviar
              </button>
            </div>
            <p className="mt-2 text-badge text-text-muted">La IA puede equivocarse: revisa las citas antes de estudiar con la respuesta.</p>
          </form>
        </div>

        <aside className="space-y-4">
          <div className="rounded-lg border border-border-subtle bg-bg-surface p-5">
            <h3 className="text-label-strong text-text-primary">Fuentes · Redes</h3>
            <p className="mt-1.5 text-body-small text-text-secondary">La IA solo busca en estos documentos.</p>
            <ul className="mt-3 space-y-3">
              {sources.map((s) => (
                <li key={s.id}>
                  <label className={`flex items-start gap-2.5 ${s.ready ? 'cursor-pointer' : 'opacity-70'}`}>
                    <input
                      type="checkbox"
                      checked={s.enabled}
                      disabled={!s.ready}
                      onChange={() => setSources((list) => list.map((x) => (x.id === s.id ? { ...x, enabled: !x.enabled } : x)))}
                      className="mt-1 size-4 accent-accent-strong"
                    />
                    <span>
                      <span className="block text-body-small text-text-primary">{s.title}</span>
                      <span className="block text-badge text-text-muted">{s.detail}</span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-lg border border-border-subtle bg-bg-surface p-5">
            <h3 className="text-label-strong text-text-primary">Cómo responde</h3>
            <ol className="mt-3 space-y-2.5 text-body-small text-text-secondary">
              {DEMO_HOW_IT_WORKS.map((step, i) => <li key={step}>{i + 1}. {step}</li>)}
            </ol>
          </div>
        </aside>
      </div>
    </section>
  )
}
