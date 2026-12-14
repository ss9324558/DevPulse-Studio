import { afterEach, describe, expect, it, vi } from 'vitest'
import { createApp } from '../src/app.js'
import { request } from './http.js'

const payload = { module: 'code-auditor', primaryInput: 'const password = "demo-only"' }
const send = (app, body = payload, headers = {}) =>
  request(app, { method: 'POST', path: '/api/analyze', body, headers })
afterEach(() => vi.restoreAllMocks())

describe('analysis orchestration', () => {
  it('never calls a provider in mock mode, even with BYOK', async () => {
    const upstream = vi
      .spyOn(globalThis, 'fetch')
      .mockRejectedValue(new Error('Unexpected upstream call'))
    // In HTTP transport mode fetch is the local test client, so use in-process here.
    const previous = process.env.DEVPULSE_TEST_TRANSPORT
    delete process.env.DEVPULSE_TEST_TRANSPORT
    try {
      const app = createApp({ env: {} })
      const first = await send(app, payload, {
        'x-user-api-key': 'test-only-key',
        'x-ai-provider': 'groq',
      })
      const second = await send(app)
      expect(first.status).toBe(200)
      expect(first.body).toEqual(second.body)
      expect(JSON.stringify(first.body)).not.toContain('test-only-key')
      expect(upstream).not.toHaveBeenCalled()
    } finally {
      if (previous === undefined) delete process.env.DEVPULSE_TEST_TRANSPORT
      else process.env.DEVPULSE_TEST_TRANSPORT = previous
    }
  })

  it('returns 503 when a live adapter is unavailable', async () => {
    const app = createApp({ env: { USE_MOCK_AI: 'false' } })
    expect((await request(app)).body).toMatchObject({ mockMode: false, analysisAvailable: false })
    const result = await send(app)
    expect(result.status).toBe(503)
    expect(result.body.error.code).toBe('UPSTREAM_ERROR')
  })

  it.each([
    [],
    { ...payload, primaryInput: 42 },
    { ...payload, secondaryInput: {} },
    { ...payload, secondaryInput: 'x'.repeat(30001) },
  ])('rejects invalid request shape or input', async (body) => {
    const result = await send(createApp({ env: {} }), body)
    expect(result.status).toBe(400)
    expect(result.body.error.code).toBe('INVALID_INPUT')
  })

  it('rejects unsupported providers', async () => {
    const result = await send(createApp({ env: {} }), payload, { 'x-ai-provider': 'unknown' })
    expect(result.status).toBe(400)
  })

  it('accepts exactly 30000 characters and returns the documented section shape', async () => {
    const result = await send(createApp({ env: {} }), {
      ...payload,
      primaryInput: 'x'.repeat(30000),
    })
    expect(result.status).toBe(200)
    expect(result.body).toMatchObject({ success: true, mocked: true, module: 'code-auditor' })
    expect(result.body.score).toBeGreaterThanOrEqual(0)
    expect(result.body.score).toBeLessThanOrEqual(100)
    for (const section of result.body.sections) {
      expect(typeof section.title).toBe('string')
      expect(typeof section.content).toBe('string')
      expect(['info', 'low', 'medium', 'high', 'critical']).toContain(section.severity)
    }
  })
})
