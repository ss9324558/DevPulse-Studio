export const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000'

export async function api(path, { body: payload, headers, ...options } = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    signal: options.signal || AbortSignal.timeout(20000),
    headers: {
      ...(payload === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...headers,
    },
    body: payload === undefined ? undefined : JSON.stringify(payload),
  })
  const body = await response
    .json()
    .catch(() => ({ success: false, error: { message: 'Server returned invalid JSON' } }))
  if (!response.ok || body.success === false)
    throw new Error(body.error?.message || 'Request failed')
  return body
}

export async function analyze(payload, options = {}) {
  const provider = sessionStorage.getItem('devpulse.provider')
  const key = sessionStorage.getItem('devpulse.key')
  return api('/api/analyze', {
    method: 'POST',
    body: payload,
    ...options,
    headers: {
      ...(provider ? { 'x-ai-provider': provider } : {}),
      ...(key ? { 'x-user-api-key': key } : {}),
    },
  })
}

export async function health() {
  return api('/api/health')
}
