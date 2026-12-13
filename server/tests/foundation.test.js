import { describe, expect, it } from 'vitest'
import { createApp } from '../src/app.js'
import { readConfig } from '../src/config.js'
import { request } from './http.js'

describe('backend foundation', () => {
  it('applies safe defaults and rejects invalid configuration', () => {
    expect(readConfig({})).toMatchObject({
      port: 5000,
      mockMode: true,
      provider: 'gemini',
      rateLimitMax: 30,
    })
    for (const env of [
      { PORT: 'bad' },
      { RATE_LIMIT_MAX: '0' },
      { RATE_LIMIT_WINDOW_MS: 'Infinity' },
      { USE_MOCK_AI: 'yes' },
      { AI_PROVIDER: 'other' },
      { CLIENT_ORIGIN: 'https://user:pass@example.com' },
    ]) {
      expect(() => readConfig(env)).toThrow()
    }
  })

  it('supports legacy environment aliases and gives canonical names precedence', () => {
    expect(
      readConfig({ CLIENT_URL: 'http://localhost:3000', RATE_LIMIT_MAX_REQUESTS: '50' }),
    ).toMatchObject({ clientOrigin: 'http://localhost:3000', rateLimitMax: 50 })
    expect(
      readConfig({
        CLIENT_URL: 'http://localhost:3000',
        CLIENT_ORIGIN: 'http://localhost:5173',
        RATE_LIMIT_MAX_REQUESTS: '50',
        RATE_LIMIT_MAX: '20',
      }),
    ).toMatchObject({ clientOrigin: 'http://localhost:5173', rateLimitMax: 20 })
  })

  it('returns a JSON envelope and retry headers for rate limits', async () => {
    const app = createApp({ env: { RATE_LIMIT_MAX: '1' } })
    expect((await request(app)).status).toBe(200)
    const limited = await request(app)
    expect(limited.status).toBe(429)
    expect(limited.body).toMatchObject({ success: false, error: { code: 'RATE_LIMITED' } })
    expect(limited.headers.get('retry-after')).toBeTruthy()
  })

  it('does not rate-limit non-API paths', async () => {
    const app = createApp({ env: { RATE_LIMIT_MAX: '1' } })
    await request(app)
    expect((await request(app, { path: '/unrelated' })).status).toBe(404)
  })

  it('allows the configured browser origin and rejects other origins', async () => {
    const app = createApp({ env: {} })
    const allowed = await request(app, { headers: { Origin: 'http://localhost:5173' } })
    expect(allowed.headers.get('access-control-allow-origin')).toBe('http://localhost:5173')
    const denied = await request(app, { headers: { Origin: 'https://other.example' } })
    expect(denied.status).toBe(403)
    expect(denied.body.error.code).toBe('FORBIDDEN')
    expect(denied.headers.get('access-control-allow-origin')).toBeNull()
  })

  it('accepts preflight for BYOK headers without consuming quota', async () => {
    const app = createApp({ env: { RATE_LIMIT_MAX: '1' } })
    const preflight = await request(app, {
      method: 'OPTIONS',
      path: '/api/analyze',
      headers: {
        Origin: 'http://localhost:5173',
        'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Headers': 'x-user-api-key,x-ai-provider',
      },
    })
    expect(preflight.status).toBe(204)
    expect(preflight.headers.get('access-control-allow-headers')).toContain('x-user-api-key')
    expect((await request(app)).status).toBe(200)
  })

  it('returns JSON errors for malformed and oversized request bodies', async () => {
    const app = createApp({ env: {} })
    const malformed = await request(app, { method: 'POST', path: '/api/analyze', raw: '{broken' })
    expect(malformed.status).toBe(400)
    expect(malformed.body.error.code).toBe('INVALID_INPUT')
    const huge = await request(app, {
      method: 'POST',
      path: '/api/analyze',
      body: { primaryInput: 'x'.repeat(103_000) },
    })
    expect(huge.status).toBe(413)
    expect(huge.body.error.code).toBe('INVALID_INPUT')
  })

  it('does not expose secrets in health or errors', async () => {
    const secret = 'test-only-not-a-real-key'
    const app = createApp({ env: { GROQ_API_KEY: secret } })
    expect(JSON.stringify((await request(app)).body)).not.toContain(secret)
    expect((await request(app)).headers.get('x-powered-by')).toBeNull()
  })
})
