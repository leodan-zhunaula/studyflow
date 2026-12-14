import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import { gzipSync } from 'node:zlib'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import {
  assertAllowedUrl,
  fetchFeed,
  FeedError,
  isBlockedAddress,
  isInternalHostname,
  isMoodleCalendarUrl,
  type FeedFailure,
  type LookupFn,
} from './ics.downloader.js'

const ICS = 'BEGIN:VCALENDAR\r\nVERSION:2.0\r\nEND:VCALENDAR\r\n'
const TOKEN = 'SECRETO123'

// Servidor de pruebas: cada ruta simula una respuesta distinta de Moodle.
let server: Server
let other: Server // segundo servidor = "otro origen" para probar redirecciones
let base: string
let otherBase: string

const handlers: Record<string, (req: IncomingMessage, res: ServerResponse) => void> = {
  '/attachment': (_req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/calendar; charset=utf-8', 'Content-Disposition': 'attachment; filename=icalexport.ics' })
    res.end(ICS)
  },
  '/inline': (_req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/plain' })
    res.end(ICS)
  },
  '/no-content-type': (_req, res) => {
    res.writeHead(200)
    res.end(ICS)
  },
  '/gzip': (_req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/calendar', 'Content-Encoding': 'gzip' })
    res.end(gzipSync(ICS))
  },
  '/not-found': (_req, res) => {
    res.writeHead(404)
    res.end('no')
  },
  '/error': (_req, res) => {
    res.writeHead(500)
    res.end('boom')
  },
  '/html': (_req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/html' })
    res.end('<html>Inicia sesión</html>')
  },
  '/big-declared': (_req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/calendar', 'Content-Length': String(10_000) })
    res.end('x'.repeat(10_000))
  },
  '/big-streamed': (_req, res) => {
    // Sin Content-Length (chunked): el límite tiene que aplicarse al leer.
    res.writeHead(200, { 'Content-Type': 'text/calendar' })
    res.write('x'.repeat(4_000))
    res.end('y'.repeat(4_000))
  },
  '/hang': () => {
    // Nunca responde.
  },
  '/redirect-ok': (_req, res) => {
    res.writeHead(302, { Location: '/attachment' })
    res.end()
  },
  '/redirect-away': (_req, res) => {
    res.writeHead(302, { Location: `${otherBase}/attachment` })
    res.end()
  },
  '/redirect-loop': (_req, res) => {
    res.writeHead(302, { Location: '/redirect-loop' })
    res.end()
  },
}

function listen(handler: (req: IncomingMessage, res: ServerResponse) => void): Promise<{ server: Server; url: string }> {
  return new Promise((resolve) => {
    const s = createServer(handler)
    s.listen(0, '127.0.0.1', () => resolve({ server: s, url: `http://127.0.0.1:${(s.address() as AddressInfo).port}` }))
  })
}

beforeAll(async () => {
  const route = (req: IncomingMessage, res: ServerResponse) => {
    const path = (req.url ?? '').split('?')[0]
    const handler = handlers[path]
    if (handler) handler(req, res)
    else {
      res.writeHead(404)
      res.end()
    }
  }
  ;({ server, url: base } = await listen(route))
  ;({ server: other, url: otherBase } = await listen(route))
})

afterAll(async () => {
  server.closeAllConnections()
  other.closeAllConnections()
  await Promise.all([new Promise((r) => server.close(r)), new Promise((r) => other.close(r))])
})

const get = (path: string, options = {}) => fetchFeed(`${base}${path}?authtoken=${TOKEN}`, { allowLocalHttp: true, ...options })

async function reasonOf(promise: Promise<unknown>): Promise<{ reason: FeedFailure; httpStatus?: number; message: string }> {
  try {
    await promise
  } catch (error) {
    if (error instanceof FeedError) return { reason: error.reason, httpStatus: error.httpStatus, message: error.message }
    throw error
  }
  throw new Error('Se esperaba un FeedError y la descarga tuvo éxito')
}

describe('fetchFeed — descargas correctas', () => {
  it('descarga un .ics enviado como archivo adjunto', async () => {
    expect(await get('/attachment')).toBe(ICS)
  })

  it('descarga un .ics devuelto directamente en el cuerpo', async () => {
    expect(await get('/inline')).toBe(ICS)
    expect(await get('/no-content-type')).toBe(ICS)
  })

  it('descomprime las respuestas gzip', async () => {
    expect(await get('/gzip')).toBe(ICS)
  })

  it('sigue una redirección dentro del mismo origen', async () => {
    expect(await get('/redirect-ok')).toBe(ICS)
  })
})

describe('fetchFeed — errores HTTP y de contenido', () => {
  it('404 y 500 → http-status con el código', async () => {
    expect(await reasonOf(get('/not-found'))).toMatchObject({ reason: 'http-status', httpStatus: 404 })
    expect(await reasonOf(get('/error'))).toMatchObject({ reason: 'http-status', httpStatus: 500 })
  })

  it('HTML en lugar de un calendario → content-type', async () => {
    expect((await reasonOf(get('/html'))).reason).toBe('content-type')
  })

  it('rechaza una respuesta más grande que el límite, la declare o no', async () => {
    expect((await reasonOf(get('/big-declared', { maxBytes: 1_000 }))).reason).toBe('too-large')
    expect((await reasonOf(get('/big-streamed', { maxBytes: 5_000 }))).reason).toBe('too-large')
  })

  it('una respuesta que no termina → timeout', async () => {
    expect((await reasonOf(get('/hang', { timeoutMs: 150 }))).reason).toBe('timeout')
  })

  it('un servidor al que no se puede conectar → network', async () => {
    const closed = await listen(() => undefined)
    const url = closed.url
    await new Promise((r) => closed.server.close(r))
    expect((await reasonOf(fetchFeed(`${url}/x?authtoken=${TOKEN}`, { allowLocalHttp: true }))).reason).toBe('network')
  })
})

describe('fetchFeed — redirecciones y SSRF', () => {
  it('no sigue una redirección a otro origen', async () => {
    expect((await reasonOf(get('/redirect-away'))).reason).toBe('redirect')
  })

  it('corta los bucles de redirección', async () => {
    expect((await reasonOf(get('/redirect-loop'))).reason).toBe('redirect')
  })
})

describe('assertAllowedUrl', () => {
  // Sin permiso para http local (como en producción).
  it.each([
    ['texto que no es URL', 'esto no es una url'],
    ['esquema ftp', 'ftp://moodle.test/cal.ics'],
    ['esquema file', 'file:///etc/passwd'],
    ['http a un host remoto', 'http://moodle.test/cal.ics'],
    ['http a localhost', 'http://localhost:3000/cal.ics'],
    ['credenciales dentro de la URL', 'https://user:clave@moodle.test/cal.ics'],
    ['cadena vacía', ''],
  ])('rechaza %s', (_name, url) => {
    expect(() => assertAllowedUrl(url, false)).toThrow(FeedError)
  })

  it('con permiso, http a un host remoto sigue rechazado', () => {
    expect(() => assertAllowedUrl('http://moodle.test/cal.ics', true)).toThrow(FeedError)
  })

  it('acepta https y, solo con permiso, http a localhost', () => {
    expect(assertAllowedUrl('https://moodle.test/cal.ics?authtoken=a', false).hostname).toBe('moodle.test')
    expect(assertAllowedUrl('http://localhost:3000/cal.ics', true).hostname).toBe('localhost')
    expect(assertAllowedUrl('http://127.0.0.1:3000/cal.ics', true).hostname).toBe('127.0.0.1')
  })

  it('fetchFeed rechaza una URL no permitida sin hacer ninguna petición', async () => {
    expect((await reasonOf(fetchFeed('http://moodle.test/cal.ics', { allowLocalHttp: true }))).reason).toBe('invalid-url')
  })
})

describe('FeedError — sin filtraciones', () => {
  it('ningún error de descarga contiene la URL ni el token', async () => {
    const cases = [get('/not-found'), get('/html'), get('/redirect-away'), get('/big-declared', { maxBytes: 10 }), get('/hang', { timeoutMs: 100 })]
    for (const promise of cases) {
      const { message } = await reasonOf(promise)
      expect(message).not.toContain(TOKEN)
      expect(message).not.toContain('127.0.0.1')
    }
  })
})

// =============================================================================
// CP-004 — Protección SSRF (aprobada por Leo el 2026-12-14)
// =============================================================================
// El servidor descarga la URL que escribe la persona. Estas pruebas fijan que
// NUNCA llegue a pedir una dirección interna: ni escrita a mano, ni escondida
// tras un nombre de dominio que resuelve a una IP privada.

const MOODLE = 'https://aulavirtual.ejemplo.edu/calendar/export_execute.php?userid=12&authtoken=abc123'

describe('CP-004 — assertAllowedUrl rechaza destinos internos', () => {
  it.each([
    ['IPv4 privada', 'https://10.0.0.5/calendar/export_execute.php'],
    ['loopback', 'https://127.0.0.1/cal.ics'],
    ['metadatos de AWS', 'https://169.254.169.254/latest/meta-data/'],
    ['IPv6 loopback', 'https://[::1]/cal.ics'],
    ['IPv4 en decimal (127.0.0.1)', 'https://2130706433/cal.ics'],
    ['IPv4 en hexadecimal', 'https://0x7f.0.0.1/cal.ics'],
    ['IP pública escrita a mano', 'https://8.8.8.8/cal.ics'],
    ['nombre del contenedor de la BD', 'https://db/calendar/export_execute.php'],
    ['nombre del backend con puerto', 'https://backend:3000/api/health'],
    ['localhost por https', 'https://localhost/cal.ics'],
    ['sufijo .internal', 'https://metadata.google.internal/computeMetadata/v1/'],
    ['sufijo .local', 'https://moodle.local/cal.ics'],
    ['subdominio de localhost', 'https://algo.localhost/cal.ics'],
    ['puerto no estándar (PostgreSQL)', 'https://aulavirtual.ejemplo.edu:5432/calendar/export_execute.php'],
    ['puerto 8080', 'https://aulavirtual.ejemplo.edu:8080/calendar/export_execute.php'],
  ])('rechaza %s', (_name, url) => {
    expect(() => assertAllowedUrl(url, false)).toThrow(FeedError)
    // En desarrollo tampoco: la excepción es solo http://localhost.
    expect(() => assertAllowedUrl(url, true)).toThrow(FeedError)
  })

  it('acepta un Moodle público por https y con el puerto 443 explícito', () => {
    expect(assertAllowedUrl(MOODLE, false).hostname).toBe('aulavirtual.ejemplo.edu')
    expect(assertAllowedUrl(MOODLE.replace('.edu/', '.edu:443/'), false).hostname).toBe('aulavirtual.ejemplo.edu')
  })

  it('isInternalHostname distingue nombres internos de dominios públicos', () => {
    expect(isInternalHostname('db')).toBe(true)
    expect(isInternalHostname('DB.')).toBe(true)
    expect(isInternalHostname('router.lan')).toBe(true)
    expect(isInternalHostname('aulavirtual.ug.edu.ec')).toBe(false)
  })
})

describe('CP-004 — isBlockedAddress', () => {
  it.each([
    '10.1.2.3', '172.16.0.1', '172.31.255.255', '192.168.1.10', '127.0.0.1', '169.254.169.254',
    '100.64.0.1', '0.0.0.0', '224.0.0.1', '255.255.255.255',
    '::1', '::', 'fe80::1', 'fd00::1', 'fc00::abcd', '::ffff:10.0.0.1', '::ffff:127.0.0.1', '64:ff9b::a00:1',
    'no-es-una-ip',
  ])('bloquea %s', (address) => {
    expect(isBlockedAddress(address)).toBe(true)
  })

  it.each(['8.8.8.8', '172.32.0.1', '190.15.128.10', '2606:4700:4700::1111', '::ffff:8.8.8.8'])('permite %s', (address) => {
    expect(isBlockedAddress(address)).toBe(false)
  })
})

describe('CP-004 — isMoodleCalendarUrl', () => {
  it('acepta la URL que da Moodle (también en una subcarpeta)', () => {
    expect(isMoodleCalendarUrl(new URL(MOODLE))).toBe(true)
    expect(isMoodleCalendarUrl(new URL(`${MOODLE}&preset_what=all&preset_time=recentupcoming`))).toBe(true)
    expect(isMoodleCalendarUrl(new URL('https://sitio.edu/moodle/calendar/export_execute.php?userid=3&authtoken=f00d'))).toBe(true)
  })

  it.each([
    ['otra página de Moodle', 'https://aulavirtual.ejemplo.edu/my/'],
    ['un .ics cualquiera', 'https://ejemplo.com/cal.ics?userid=1&authtoken=x'],
    ['sin userid', 'https://aulavirtual.ejemplo.edu/calendar/export_execute.php?authtoken=abc'],
    ['sin authtoken', 'https://aulavirtual.ejemplo.edu/calendar/export_execute.php?userid=12'],
    ['userid no numérico', 'https://aulavirtual.ejemplo.edu/calendar/export_execute.php?userid=x&authtoken=abc'],
    ['token con caracteres raros', 'https://aulavirtual.ejemplo.edu/calendar/export_execute.php?userid=1&authtoken=%27%20OR'],
  ])('rechaza %s', (_name, url) => {
    expect(isMoodleCalendarUrl(new URL(url))).toBe(false)
  })
})

describe('CP-004 — fetchFeed comprueba la IP REAL al conectar', () => {
  // DNS falso: decide a qué IP "resuelve" cada nombre, sin salir a internet.
  const fakeDns = (addresses: string[]): LookupFn & { calls: string[] } => {
    const calls: string[] = []
    const fn = ((hostname, callback) => {
      calls.push(hostname)
      callback(null, addresses.map((address) => ({ address, family: address.includes(':') ? 6 : 4 })))
    }) as LookupFn & { calls: string[] }
    fn.calls = calls
    return fn
  }

  it.each([
    ['loopback', ['127.0.0.1']],
    ['la red de Docker', ['172.18.0.2']],
    ['metadatos de AWS', ['169.254.169.254']],
    ['IPv6 privada', ['fd12::1']],
    ['IPv4 privada envuelta en IPv6', ['::ffff:192.168.0.10']],
    ['una pública y una privada (DNS rebinding)', ['8.8.8.8', '10.0.0.1']],
  ])('un dominio público que resuelve a %s → blocked, sin conectar', async (_name, addresses) => {
    const lookup = fakeDns(addresses)
    const { reason } = await reasonOf(fetchFeed(MOODLE, { allowLocalHttp: false, lookup, timeoutMs: 2_000 }))
    expect(reason).toBe('blocked')
    expect(lookup.calls).toEqual(['aulavirtual.ejemplo.edu'])
  })

  it('un nombre que no resuelve → network (no blocked)', async () => {
    const lookup: LookupFn = (_hostname, callback) => {
      const error: NodeJS.ErrnoException = new Error('getaddrinfo ENOTFOUND')
      error.code = 'ENOTFOUND'
      callback(error, [])
    }
    expect((await reasonOf(fetchFeed(MOODLE, { allowLocalHttp: false, lookup }))).reason).toBe('network')
  })

  it('el error de un destino bloqueado no contiene la URL ni el token', async () => {
    const { message } = await reasonOf(fetchFeed(MOODLE, { allowLocalHttp: false, lookup: fakeDns(['10.0.0.1']) }))
    expect(message).not.toContain('abc123')
    expect(message).not.toContain('aulavirtual')
  })
})
