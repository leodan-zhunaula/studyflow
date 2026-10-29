import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import { gzipSync } from 'node:zlib'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { assertAllowedUrl, fetchFeed, FeedError, type FeedFailure } from './ics.downloader.js'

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
