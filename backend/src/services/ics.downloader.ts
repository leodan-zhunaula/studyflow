// =============================================================================
// services/ics.downloader.ts — Descarga segura de un calendario .ics
// =============================================================================
// La URL de Moodle lleva un TOKEN y el servidor hace la petición, así que hay
// dos riesgos que esta capa controla:
//
// 1. SSRF (Server-Side Request Forgery): que el servidor acabe pidiendo una
//    dirección interna (otra máquina de la red, un servicio local...). La URL
//    sale de `.env`, no del usuario, pero una REDIRECCIÓN del servidor remoto
//    podría llevarnos a otro sitio. Por eso: solo https, sin credenciales en la
//    URL, y las redirecciones solo se siguen si van al MISMO origen.
// 2. Respuestas abusivas o equivocadas: un cuerpo enorme (o un gzip que se
//    expande), una espera infinita, o HTML de una página de login en lugar del
//    .ics. Por eso: tope de tamaño (contado al leer), tiempo máximo total y
//    comprobación del tipo de contenido.
//
// Los errores llevan un MOTIVO (FeedFailure), nunca la URL ni el token.
// -----------------------------------------------------------------------------

export type FeedFailure =
  | 'invalid-url' // la URL no está permitida (esquema, credenciales...)
  | 'timeout' // tardó más del tiempo máximo
  | 'network' // sin conexión, DNS, TLS...
  | 'http-status' // el servidor respondió con un código distinto de 200
  | 'redirect' // redirección no permitida o demasiadas
  | 'too-large' // la respuesta supera el tamaño máximo
  | 'content-type' // no parece un calendario (p. ej. HTML)

export class FeedError extends Error {
  constructor(
    public readonly reason: FeedFailure,
    // Código HTTP, solo para 'http-status'. Es un dato seguro de registrar.
    public readonly httpStatus?: number,
  ) {
    super(`Fallo al descargar el calendario: ${reason}`)
    this.name = 'FeedError'
  }
}

export interface FeedOptions {
  maxBytes?: number
  timeoutMs?: number
  maxRedirects?: number
  // http://localhost solo se admite fuera de producción (feed de pruebas y tests).
  allowLocalHttp?: boolean
}

export const DEFAULT_MAX_BYTES = 5 * 1024 * 1024 // 5 MB: un año de calendario ocupa unos KB
export const DEFAULT_TIMEOUT_MS = 15_000
const DEFAULT_MAX_REDIRECTS = 3

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]'])

// Tipos de contenido aceptables para un .ics. Si el servidor no manda ninguno
// se acepta y decide el contenido (el servicio exige 'BEGIN:VCALENDAR').
const ACCEPTED_CONTENT_TYPE = /^(text\/calendar|application\/ics|application\/x-ical|application\/octet-stream|text\/plain)\b/i

export function isLocalHost(url: URL): boolean {
  return LOCAL_HOSTS.has(url.hostname)
}

// Devuelve la URL ya parseada o lanza FeedError('invalid-url').
export function assertAllowedUrl(raw: string, allowLocalHttp: boolean): URL {
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    throw new FeedError('invalid-url')
  }
  if (url.username || url.password) throw new FeedError('invalid-url')

  const secure = url.protocol === 'https:'
  const localHttp = url.protocol === 'http:' && allowLocalHttp && isLocalHost(url)
  if (!secure && !localHttp) throw new FeedError('invalid-url')
  return url
}

// Lee el cuerpo contando bytes y se detiene al pasar el límite. `res.text()` leería
// todo en memoria antes de poder comprobar nada.
async function readLimited(res: Response, maxBytes: number): Promise<string> {
  const declared = Number(res.headers.get('content-length'))
  if (Number.isFinite(declared) && declared > maxBytes) throw new FeedError('too-large')

  if (!res.body) return ''
  const reader = res.body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    total += value.byteLength
    if (total > maxBytes) {
      await reader.cancel().catch(() => undefined)
      throw new FeedError('too-large')
    }
    chunks.push(value)
  }
  return Buffer.concat(chunks).toString('utf-8')
}

// Descarga el .ics. Sirve igual si el servidor lo manda como archivo adjunto
// (Content-Disposition: attachment) o como cuerpo directo: en ambos casos el
// contenido llega en el cuerpo de la respuesta.
export async function fetchFeed(rawUrl: string, options: FeedOptions = {}): Promise<string> {
  const {
    maxBytes = DEFAULT_MAX_BYTES,
    timeoutMs = DEFAULT_TIMEOUT_MS,
    maxRedirects = DEFAULT_MAX_REDIRECTS,
    allowLocalHttp = process.env.NODE_ENV !== 'production',
  } = options

  const origin = assertAllowedUrl(rawUrl, allowLocalHttp)
  // Un único límite de tiempo para TODO (conexión + redirecciones + cuerpo).
  const signal = AbortSignal.timeout(timeoutMs)

  let current = origin
  try {
    for (let hop = 0; ; hop++) {
      // redirect: 'manual' => fetch NO sigue redirecciones solo; las revisamos nosotros.
      const res = await fetch(current, { redirect: 'manual', signal })

      if (res.status >= 300 && res.status < 400) {
        const location = res.headers.get('location')
        await res.body?.cancel().catch(() => undefined)
        if (!location || hop >= maxRedirects) throw new FeedError('redirect')
        const next = new URL(location, current)
        // Mismo origen (esquema + host + puerto): evita saltar a otro servidor o bajar a http.
        if (next.origin !== origin.origin) throw new FeedError('redirect')
        current = next
        continue
      }

      if (res.status !== 200) {
        await res.body?.cancel().catch(() => undefined)
        throw new FeedError('http-status', res.status)
      }

      const contentType = res.headers.get('content-type')
      if (contentType && !ACCEPTED_CONTENT_TYPE.test(contentType)) {
        await res.body?.cancel().catch(() => undefined)
        throw new FeedError('content-type')
      }

      return await readLimited(res, maxBytes)
    }
  } catch (error) {
    if (error instanceof FeedError) throw error
    // AbortSignal.timeout lanza TimeoutError, también si salta mientras se lee el cuerpo.
    if (error instanceof Error && error.name === 'TimeoutError') throw new FeedError('timeout')
    // Cualquier otro (DNS, conexión rechazada, TLS): se descarta el original porque
    // su mensaje puede incluir la URL.
    throw new FeedError('network')
  }
}
