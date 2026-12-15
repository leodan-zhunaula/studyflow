// =============================================================================
// e2e/support/fake-moodle.cjs — «Moodle» falso para el E2E (nunca el real)
// =============================================================================
// Sirve un calendario .ics fijo en http://localhost:PORT/feed.ics. Con
// POST /feed  el cuerpo reemplaza el calendario (para probar cambios entre sincronizaciones)
// y con  POST /reset  vuelve al calendario inicial.
// -----------------------------------------------------------------------------
const http = require('node:http')
const PORT = Number(process.env.FAKE_MOODLE_PORT || 3212)

const event = (uid, title, start, category) =>
  ['BEGIN:VEVENT', `UID:${uid}@moodle.e2e`, `SUMMARY:${title}`, 'DESCRIPTION:Evento de prueba E2E', `DTSTART:${start}`, `DTEND:${start}`, `CATEGORIES:${category}`, 'END:VEVENT'].join('\r\n')

const INITIAL = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//StudyFlow E2E//ES', event('1001', 'Entrega E2E uno', '20270115T150000Z', 'CURSO_E2E_001'), event('1002', 'Entrega E2E dos', '20270120T150000Z', 'CURSO_E2E_001'), 'END:VCALENDAR', ''].join('\r\n')

let feed = INITIAL
http
  .createServer((req, res) => {
    if (req.method === 'GET' && req.url?.startsWith('/feed.ics')) {
      res.writeHead(200, { 'Content-Type': 'text/calendar; charset=utf-8' })
      return res.end(feed)
    }
    if (req.method === 'POST' && req.url === '/reset') {
      feed = INITIAL
      res.writeHead(204)
      return res.end()
    }
    if (req.method === 'POST' && req.url === '/feed') {
      let body = ''
      req.on('data', (d) => (body += d))
      req.on('end', () => {
        feed = body
        res.writeHead(204)
        res.end()
      })
      return
    }
    res.writeHead(404)
    res.end()
  })
  .listen(PORT, '127.0.0.1', () => console.log(`[fake-moodle] escuchando en :${PORT}`))
