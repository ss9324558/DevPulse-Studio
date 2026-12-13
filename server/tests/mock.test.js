import { describe, expect, it } from 'vitest'
import { createApp } from '../src/app.js'
import { createMockStore } from '../src/services/mockStore.js'
import { mockSchemaSample } from '../../shared/samples.js'
import { request } from './http.js'
const register = (app, body = mockSchemaSample) =>
  request(app, { method: 'POST', path: '/api/mock/register', body })
const validate = (app, endpointId, payload) =>
  request(app, { method: 'POST', path: '/api/mock/validate', body: { endpointId, payload } })

describe('temporary mock endpoints', () => {
  it('registers, generates, validates, counts hits, and deletes', async () => {
    const app = createApp({ env: {} })
    const registration = await register(app)
    expect(registration.status).toBe(201)
    const { endpointId, url } = registration.body
    const live = await request(app, { path: url })
    expect(live.status).toBe(200)
    expect(live.body).toHaveLength(3)
    expect(live.headers.get('x-mock-hits')).toBe('1')
    expect((await validate(app, endpointId, live.body)).body.valid).toBe(true)
    live.body[0].email = 42
    const mismatch = await validate(app, endpointId, live.body)
    expect(mismatch.body.valid).toBe(false)
    expect(mismatch.body.mismatches[0].path).toBe('$[0].email')
    expect((await request(app, { method: 'DELETE', path: `/api/mock/${endpointId}` })).status).toBe(
      200,
    )
    expect((await request(app, { path: url })).status).toBe(404)
    expect((await validate(app, endpointId, [])).status).toBe(404)
  })
  it('uses configured HTTP method and status', async () => {
    const app = createApp({ env: {} })
    const { body } = await register(app, { ...mockSchemaSample, method: 'POST', statusCode: 503 })
    expect((await request(app, { path: body.url })).status).toBe(405)
    expect((await request(app, { path: body.url, method: 'POST' })).status).toBe(503)
  })
  it('expires lazily and reclaims capacity before registration', async () => {
    let now = 0
    const store = createMockStore({ clock: () => now, ttlMs: 100, capacity: 1 })
    const app = createApp({ env: {}, mockStore: store })
    const first = await register(app)
    expect((await register(app)).status).toBe(429)
    now = 101
    expect((await request(app, { path: first.body.url })).status).toBe(404)
    expect((await register(app)).status).toBe(201)
  })
  it('clamps latency and re-checks deletion after an in-flight delay', async () => {
    const delays = []
    let release
    const store = createMockStore({
      sleep: (ms) => {
        delays.push(ms)
        return new Promise((resolve) => {
          release = resolve
        })
      },
    })
    const item = store.register({ ...mockSchemaSample, delayMs: 10000 })
    const response = store.invoke(item.endpointId, 'GET')
    expect(delays).toEqual([5000])
    store.delete(item.endpointId)
    release()
    await expect(response).rejects.toMatchObject({ status: 404 })
    const negative = createMockStore({
      sleep: async (ms) => {
        expect(ms).toBe(0)
      },
    })
    await negative.invoke(negative.register({ ...mockSchemaSample, delayMs: -5 }).endpointId, 'GET')
  })
  it('counts concurrent calls without losing increments', async () => {
    const store = createMockStore({ sleep: async () => {} })
    const { endpointId } = store.register(mockSchemaSample)
    const results = await Promise.all(
      Array.from({ length: 20 }, () => store.invoke(endpointId, 'GET')),
    )
    expect(results.map((result) => result.hits).sort((a, b) => a - b)).toEqual(
      Array.from({ length: 20 }, (_, i) => i + 1),
    )
  })
  it.each([
    null,
    { count: 0 },
    { count: 101 },
    { method: 'HEAD' },
    { statusCode: 204 },
    { statusCode: 999 },
    { delayMs: 'bad' },
    { schema: {} },
    { schema: { value: [] } },
    { schema: { value: 'unknown' } },
    { schema: { constructor: 'string' } },
  ])('rejects invalid registration configuration', async (patch) => {
    const response = await register(
      createApp({ env: {} }),
      patch === null ? null : { ...mockSchemaSample, ...patch },
    )
    expect(response.status).toBe(400)
  })
  it('supports all native field types and reports missing, extra and invalid fields', async () => {
    const store = createMockStore({ sleep: async () => {} })
    const { endpointId } = store.register({
      ...mockSchemaSample,
      count: 1,
      schema: {
        id: 'uuid',
        name: 'fullName',
        email: 'email',
        value: 'number',
        enabled: 'boolean',
        created: 'date',
        text: 'string',
        role: ['admin', 'member'],
      },
    })
    const { payload } = await store.invoke(endpointId, 'GET')
    expect(store.validate({ endpointId, payload }).valid).toBe(true)
    delete payload[0].name
    payload[0].extra = true
    payload[0].role = 'invalid'
    payload[0].id = 'not-a-uuid'
    expect(store.validate({ endpointId, payload }).mismatches).toHaveLength(4)
    expect(store.validate({ endpointId, payload: {} }).valid).toBe(false)
    expect(store.validate({ endpointId, payload: [] }).valid).toBe(false)
  })
})
