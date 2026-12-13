function integer(value, fallback, name, maximum = Number.MAX_SAFE_INTEGER) {
  const parsed = value === undefined || value === '' ? fallback : Number(value)
  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > maximum) {
    throw new Error(`${name} must be a positive integer at most ${maximum}`)
  }
  return parsed
}

export function readConfig(env = process.env) {
  const mockValue = String(env.USE_MOCK_AI ?? 'true').toLowerCase()
  if (!['true', 'false'].includes(mockValue)) throw new Error('USE_MOCK_AI must be true or false')
  const provider = env.AI_PROVIDER || 'gemini'
  if (!['gemini', 'groq'].includes(provider)) throw new Error('AI_PROVIDER must be gemini or groq')
  const clientOrigin = env.CLIENT_ORIGIN || env.CLIENT_URL || 'http://localhost:5173'
  let url
  try {
    url = new URL(clientOrigin)
  } catch {
    throw new Error('CLIENT_ORIGIN must be an HTTP(S) origin')
  }
  if (
    !['http:', 'https:'].includes(url.protocol) ||
    url.origin !== clientOrigin ||
    url.username ||
    url.password
  ) {
    throw new Error('CLIENT_ORIGIN must be an HTTP(S) origin without a path or credentials')
  }
  return {
    port: integer(env.PORT, 5000, 'PORT', 65535),
    mockMode: mockValue === 'true',
    provider,
    clientOrigin,
    rateWindowMs: integer(env.RATE_LIMIT_WINDOW_MS, 60_000, 'RATE_LIMIT_WINDOW_MS', 2_147_483_647),
    rateLimitMax: integer(env.RATE_LIMIT_MAX ?? env.RATE_LIMIT_MAX_REQUESTS, 30, 'RATE_LIMIT_MAX'),
  }
}
