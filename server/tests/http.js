import { once } from 'node:events'
import { IncomingMessage, ServerResponse } from 'node:http'
import { Duplex } from 'node:stream'

// Run the actual Express middleware using Node HTTP objects without opening a port.
// Set DEVPULSE_TEST_TRANSPORT=http to also exercise TCP where listeners are allowed.
export async function request(app, options = {}) {
  if (process.env.DEVPULSE_TEST_TRANSPORT === 'http') return requestOverHttp(app, options)
  const { method = 'GET', path = '/api/health', body, raw, headers = {} } = options
  const payload = raw ?? (body !== undefined ? JSON.stringify(body) : '')
  const chunks = []
  const socket = new Duplex({
    read() {},
    write(chunk, encoding, done) {
      chunks.push(Buffer.from(chunk))
      done()
    },
  })
  socket.remoteAddress = '127.0.0.1'
  const req = new IncomingMessage(socket)
  req.method = method
  req.url = path
  req.headers = {
    host: 'localhost',
    ...Object.fromEntries(
      Object.entries(headers).map(([key, value]) => [key.toLowerCase(), value]),
    ),
  }
  if (payload) {
    req.headers['content-type'] ??= 'application/json'
    req.headers['content-length'] = String(Buffer.byteLength(payload))
  }
  const res = new ServerResponse(req)
  res.assignSocket(socket)
  const finished = once(res, 'finish')
  req.push(payload || null)
  if (payload) req.push(null)
  app.handle(req, res)
  await finished
  const wire = Buffer.concat(chunks).toString()
  const text = wire.slice(wire.indexOf('\r\n\r\n') + 4)
  socket.destroy()
  return {
    status: res.statusCode,
    body: text ? JSON.parse(text) : null,
    headers: new Headers(res.getHeaders()),
  }
}

async function requestOverHttp(
  app,
  { method = 'GET', path = '/api/health', body, raw, headers = {} } = {},
) {
  const server = app.listen(0, '127.0.0.1')
  try {
    await once(server, 'listening')
    const response = await fetch(`http://127.0.0.1:${server.address().port}${path}`, {
      method,
      headers: {
        ...(body !== undefined || raw !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...headers,
      },
      body: raw ?? (body !== undefined ? JSON.stringify(body) : undefined),
    })
    const text = await response.text()
    return {
      status: response.status,
      body: text ? JSON.parse(text) : null,
      headers: response.headers,
    }
  } finally {
    server.closeAllConnections()
    await new Promise((resolve) => server.close(resolve))
  }
}
