// =============================================================================
// services/ics.downloader.ts — Descarga segura de un calendario .ics
// =============================================================================
// La URL de Moodle lleva un TOKEN y el servidor hace la petición, así que hay
// dos riesgos que esta capa controla:
//
// 1. SSRF (Server-Side Request Forgery): que el servidor acabe pidiendo una
//    dirección interna (la base de datos `db`, otro servicio de la red, el
//    servicio de metadatos de AWS...). La URL la escribe el usuario, así que
//    se defiende en TRES capas (CP-004, aprobado por Leo el 2026-12-14):
//      a) Forma de la URL (`assertAllowedUrl`): solo https, puerto estándar,
//         sin credenciales, sin IP escritas a mano y sin nombres internos
//         (`db`, `localhost`, `*.internal`...).
//      b) Destino REAL (`guardedLookup`): al conectar se resuelve el nombre y
//         se rechaza si CUALQUIERA de sus IP es privada, de loopback,
//         link-local o reservada. Se comprueba en el momento de conectar (no
//         antes) para que un DNS que cambia de respuesta entre la comprobación
//         y la conexión (DNS rebinding) no pueda colarse.
//      c) Redirecciones: solo al MISMO origen, y cada salto pasa por (b).
//    La forma de URL de calendario de Moodle (`assertMoodleCalendarUrl`) se
//    exige al guardar o probar una URL nueva (moodle.service.ts).
// 2. Respuestas abusivas o equivocadas: un cuerpo enorme (o un gzip que se
//    expande), una espera infinita, o HTML de una página de login en lugar del
//    .ics. Por eso: tope de tamaño (contado al leer), tiempo máximo total y
//    comprobación del tipo de contenido.
//
// Los errores llevan un MOTIVO (FeedFailure), nunca la URL ni el token.
// -----------------------------------------------------------------------------

import { lookup as dnsLookup, type LookupAddress } from 'node:dns'
import { BlockList, isIP } from 'node:net'
import { Agent, fetch as undiciFetch } from 'undici'

export type FeedFailure =
  | 'invalid-url' // la URL no está permitida (esquema, credenciales, host interno...)
  | 'blocked' // el nombre resuelve a una IP interna o reservada (SSRF)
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
  // Resolución DNS. Las pruebas inyectan una falsa para simular un nombre que
  // apunta a la red interna sin depender de internet.
  lookup?: LookupFn
}

// Misma firma que `dns.lookup` en su forma { all: true }.
export type LookupFn = (
  hostname: string,
  callback: (error: NodeJS.ErrnoException | null, addresses: LookupAddress[]) => void,
) => void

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

// Terminaciones de nombres que solo existen dentro de una red privada.
const INTERNAL_SUFFIXES = ['.localhost', '.local', '.internal', '.intranet', '.lan', '.home.arpa', '.corp']

// ¿Es un nombre de máquina INTERNO? `db`, `backend` o `metadata` (una sola
// palabra, sin punto) solo se resuelven dentro de la red de Docker o de la
// empresa; un Moodle público siempre tiene un dominio con punto.
export function isInternalHostname(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/\.$/, '')
  if (!host.includes('.')) return true
  return INTERNAL_SUFFIXES.some((suffix) => host.endsWith(suffix))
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

  // Única excepción: el calendario de ejemplo en desarrollo (http://localhost).
  // `allowLocalHttp` es false en producción.
  if (url.protocol === 'http:' && allowLocalHttp && isLocalHost(url)) return url

  if (url.protocol !== 'https:') throw new FeedError('invalid-url')
  // Puerto estándar de https (443). `url.port` queda vacío si es el de por
  // defecto; cualquier otro (5432 de PostgreSQL, 3000 del backend...) se rechaza.
  if (url.port !== '') throw new FeedError('invalid-url')
  // Una IP escrita a mano (https://10.0.0.5/, https://[::1]/, https://2130706433/)
  // no es la dirección de un Moodle real. `new URL` ya normaliza las formas
  // raras (decimal, hexadecimal) a IPv4, así que `isIP` las detecta todas.
  if (isIP(url.hostname.replace(/^\[|\]$/g, '')) !== 0) throw new FeedError('invalid-url')
  if (isInternalHostname(url.hostname)) throw new FeedError('invalid-url')
  return url
}

// ¿Tiene la forma de la URL que da Moodle en Calendario > Exportar calendario >
// Obtener URL del calendario? Ejemplo (sin el token real):
//   https://aulavirtual.ejemplo.edu/calendar/export_execute.php?userid=12&authtoken=abc...&preset_what=all&preset_time=recentupcoming
// Moodle puede estar en una subcarpeta (https://sitio.edu/moodle/calendar/...),
// por eso se mira el FINAL de la ruta.
export function isMoodleCalendarUrl(url: URL): boolean {
  if (!url.pathname.endsWith('/calendar/export_execute.php')) return false
  const userid = url.searchParams.get('userid')
  const authtoken = url.searchParams.get('authtoken')
  return Boolean(userid && /^\d+$/.test(userid) && authtoken && /^[A-Za-z0-9_-]{1,128}$/.test(authtoken))
}

// Rangos que NUNCA son un Moodle público. Fuente: registros de IANA de
// direcciones de propósito especial (IPv4 e IPv6).
const BLOCKED_RANGES = new BlockList()
for (const [network, prefix] of [
  ['0.0.0.0', 8], // «esta red»
  ['10.0.0.0', 8], // privada
  ['100.64.0.0', 10], // NAT de operador
  ['127.0.0.0', 8], // loopback
  ['169.254.0.0', 16], // link-local (incluye 169.254.169.254, metadatos de AWS)
  ['172.16.0.0', 12], // privada (la red de Docker suele estar aquí)
  ['192.0.0.0', 24], // reservada IETF
  ['192.0.2.0', 24], // documentación
  ['192.168.0.0', 16], // privada
  ['198.18.0.0', 15], // pruebas de rendimiento
  ['198.51.100.0', 24], // documentación
  ['203.0.113.0', 24], // documentación
  ['224.0.0.0', 4], // multicast
  ['240.0.0.0', 4], // reservada y broadcast
] as const) {
  BLOCKED_RANGES.addSubnet(network, prefix, 'ipv4')
}
for (const [network, prefix] of [
  ['::', 128], // sin especificar
  ['::1', 128], // loopback
  ['64:ff9b::', 96], // NAT64 (traduce a IPv4, podría apuntar a una privada)
  ['100::', 64], // descarte
  ['2001:db8::', 32], // documentación
  ['fc00::', 7], // privada (ULA)
  ['fe80::', 10], // link-local
  ['ff00::', 8], // multicast
] as const) {
  BLOCKED_RANGES.addSubnet(network, prefix, 'ipv6')
}

export function isBlockedAddress(address: string): boolean {
  const family = isIP(address)
  if (family === 0) return true // lo que no es una IP no se deja pasar
  if (family === 4) return BLOCKED_RANGES.check(address, 'ipv4')
  // IPv6 que «envuelve» una IPv4 (::ffff:10.0.0.5): se juzga por la IPv4.
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(address)
  if (mapped) return BLOCKED_RANGES.check(mapped[1], 'ipv4')
  return BLOCKED_RANGES.check(address, 'ipv6')
}

// Error interno con el que la resolución DNS avisa de un destino bloqueado.
const BLOCKED_CODE = 'ERR_STUDYFLOW_BLOCKED_DESTINATION'

const defaultLookup: LookupFn = (hostname, callback) => dnsLookup(hostname, { all: true }, callback)

// Resolución DNS que usa el agente HTTP al CONECTAR: si alguna IP es interna,
// la conexión no llega a abrirse.
function createGuardedLookup(resolve: LookupFn) {
  return (
    hostname: string,
    options: { all?: boolean },
    callback: (error: NodeJS.ErrnoException | null, address: string | LookupAddress[], family?: number) => void,
  ): void => {
    resolve(hostname, (error, addresses) => {
      if (error) return callback(error, '')
      // Se exige que TODAS sean públicas: si una sola es interna, se rechaza,
      // porque no controlamos cuál de ellas elegirá la conexión.
      if (addresses.length === 0 || addresses.some((a) => isBlockedAddress(a.address))) {
        const blocked: NodeJS.ErrnoException = new Error('Destino no permitido')
        blocked.code = BLOCKED_CODE
        return callback(blocked, '')
      }
      if (options.all) return callback(null, addresses)
      callback(null, addresses[0].address, addresses[0].family)
    })
  }
}

// ¿El fallo de fetch vino de nuestra resolución bloqueada? undici envuelve el
// error original en `cause` (a veces en varios niveles).
function isBlockedError(error: unknown): boolean {
  for (let current = error, depth = 0; current && depth < 5; depth++) {
    if ((current as NodeJS.ErrnoException).code === BLOCKED_CODE) return true
    current = (current as { cause?: unknown }).cause
  }
  return false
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

    lookup = defaultLookup,
  } = options

  const origin = assertAllowedUrl(rawUrl, allowLocalHttp)
  // Un único límite de tiempo para TODO (conexión + redirecciones + cuerpo).
  const signal = AbortSignal.timeout(timeoutMs)
  // El calendario de ejemplo de desarrollo vive en localhost: es la única
  // descarga que no pasa por la resolución vigilada.
  const devSample = origin.protocol === 'http:'
  const dispatcher = devSample ? undefined : new Agent({ connect: { lookup: createGuardedLookup(lookup) } })

  let current = origin
  try {
    for (let hop = 0; ; hop++) {
      // redirect: 'manual' => fetch NO sigue redirecciones solo; las revisamos nosotros.
      const res = await undiciFetch(current, { redirect: 'manual', signal, dispatcher })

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
    if (isBlockedError(error)) throw new FeedError('blocked')
    // AbortSignal.timeout lanza TimeoutError, también si salta mientras se lee el cuerpo.
    if (error instanceof Error && error.name === 'TimeoutError') throw new FeedError('timeout')
    // Cualquier otro (DNS, conexión rechazada, TLS): se descarta el original porque
    // su mensaje puede incluir la URL.
    throw new FeedError('network')
  } finally {
    await dispatcher?.close().catch(() => undefined)
  }
}
