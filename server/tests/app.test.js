import { request } from './http.js'
import { describe, expect, it } from 'vitest'
import { createApp } from '../src/app.js'

const app = createApp({
  env: {
    USE_MOCK_AI: 'true',
    AI_PROVIDER: 'gemini',
    CLIENT_URL: 'http://localhost:5173',
    RATE_LIMIT_MAX_REQUESTS: '100',
  },
})

describe('DevPulse API', () => {
  it('reports health and mock mode', async () => {
    const response = await request(app)
    expect(response.status).toBe(200)
    expect(response.body).toMatchObject({
      success: true,
      status: 'ok',
      mockMode: true,
      analysisAvailable: true,
      provider: 'gemini',
    })
  })

  it.each(['code-auditor', 'log-analyzer'])(
    'returns a deterministic response for %s',
    async (module) => {
      const response = await request(app, {
        method: 'POST',
        path: '/api/analyze',
        body: { module, primaryInput: 'Error: connection timeout at request handler' },
      })
      expect(response.status).toBe(200)
      expect(response.body).toMatchObject({ success: true, mocked: true, module })
      expect(response.body.sections.length).toBeGreaterThan(0)
    },
  )

  it('rejects unsupported modules', async () => {
    const response = await request(app, {
      method: 'POST',
      path: '/api/analyze',
      body: { module: 'resume-matcher', primaryInput: 'hello' },
    })
    expect(response.status).toBe(400)
    expect(response.body.error.code).toBe('INVALID_INPUT')
  })

  it('rejects empty and oversized input', async () => {
    const empty = await request(app, {
      method: 'POST',
      path: '/api/analyze',
      body: { module: 'code-auditor', primaryInput: '  ' },
    })
    expect(empty.status).toBe(400)
    const oversized = await request(app, {
      method: 'POST',
      path: '/api/analyze',
      body: { module: 'code-auditor', primaryInput: 'x'.repeat(30_001) },
    })
    expect(oversized.status).toBe(400)
  })

  it('returns a structured 404 response', async () => {
    const response = await request(app, { path: '/api/missing' })
    expect(response.status).toBe(404)
    expect(response.body).toEqual({
      success: false,
      error: { code: 'NOT_FOUND', message: 'Route not found' },
    })
  })
})
