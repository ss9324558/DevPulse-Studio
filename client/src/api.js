import { readProviderSession } from './services/providerSession.js'
export const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000'

export async function api(path, { body: payload, headers, ...options } = {}) {
  const deadline = AbortSignal.timeout(20000)
  const signal = options.signal ? AbortSignal.any([options.signal, deadline]) : deadline
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    signal,
    headers: {
      ...(payload === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...headers,
    },
    body: payload === undefined ? undefined : JSON.stringify(payload),
  })
  const body = await response.json().catch(() => {
    signal.throwIfAborted()
    throw new Error('Server returned invalid JSON')
  })
  if (!response.ok || body.success === false)
    throw new Error(body.error?.message || 'Request failed')
  return body
}

export async function analyze(payload, options = {}) {
  const { provider, key } = readProviderSession()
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
