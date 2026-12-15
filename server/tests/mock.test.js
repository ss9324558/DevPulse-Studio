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
  it('allows an exact 100 KiB validation request and rejects larger worst cases', async () => {
    const app = createApp({ env: {} })
    const schema = { id: 'uuid', ['k'.repeat(60)]: ['界'.repeat(200)], quote: ['"'.repeat(166)] }
    const config = { name: 'boundary', count: 97, schema }
    const registration = await register(app, config)
    expect(registration.status).toBe(201)
    const { endpointId, url } = registration.body
    const live = await request(app, { path: url })
    expect(live.status).toBe(200)
    expect(Buffer.byteLength(JSON.stringify({ endpointId, payload: live.body }))).toBe(102400)
    expect((await validate(app, endpointId, live.body)).body.valid).toBe(true)

    schema.quote = ['short', '"'.repeat(166) + 'x']
    const rejected = await register(app, config)
    expect(rejected.status).toBe(400)
    expect(rejected.body.error.message).toContain('100 KiB')
  })
  it('rejects generated UUID arrays too large to validate before reserving capacity', async () => {
    const app = createApp({ env: {}, mockStore: createMockStore({ capacity: 1 }) })
    const schema = Object.fromEntries(Array.from({ length: 40 }, (_, i) => ['field' + i, 'uuid']))
    expect((await register(app, { name: 'orders', count: 100, schema })).status).toBe(400)
    expect((await register(app)).status).toBe(201)
  })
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
  it('reclaims unvisited expired endpoints and checks expiry again after delay', async () => {
    let now = 0
    const store = createMockStore({
      capacity: 1,
      ttlMs: 10,
      clock: () => now,
      sleep: async (ms) => {
        now += ms
      },
    })
    store.register(mockSchemaSample)
    now = 10
    const { endpointId } = store.register({ ...mockSchemaSample, delayMs: 10 })
    await expect(store.invoke(endpointId, 'GET')).rejects.toMatchObject({ status: 404 })
    expect(store.register(mockSchemaSample).success).toBe(true)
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

describe('compiled mock contracts', () => {
  it('reports actual counts, inherited field names and unambiguous paths', async () => {
    const app = createApp({ env: {} })
    const { body } = await register(app, {
      name: 'settings',
      schema: { toString: 'string' },
      count: 2,
    })
    const response = await validate(app, body.endpointId, [{ 'user.id': true }])
    expect(response.body.mismatches).toEqual([
      { path: '$.length', expected: '2', actual: '1' },
      { path: '$[0].toString', expected: 'string', actual: 'missing' },
      { path: '$[0]["user.id"]', expected: 'no extra fields', actual: 'boolean' },
    ])
  })
  it('signals omitted rows and distinguishes a full report from an incomplete one', () => {
    const store = createMockStore()
    const { endpointId } = store.register({
      name: 'limit',
      count: 100,
      schema: { a: 'number', b: 'number' },
    })
    const payload = Array.from({ length: 100 }, () => ({}))
    const full = store.validate({ endpointId, payload })
    expect(full.mismatches).toHaveLength(200)
    expect(full.truncated).toBe(false)
    payload[99].extra = 1
    const partial = store.validate({ endpointId, payload })
    expect(partial.truncated).toBe(true)
    expect(partial.mismatches).toHaveLength(200)
    const rows = Array.from({ length: 101 }, () => ({ a: 0, b: 0 }))
    expect(store.validate({ endpointId, payload: rows })).toMatchObject({
      valid: false,
      truncated: true,
    })
  })
  it('keeps enum choices immutable across calls and distinguishes boolean and string members', async () => {
    const store = createMockStore({ sleep: async () => {} })
    const values = [false]
    const { endpointId } = store.register({ name: 'flags', schema: { flag: values } })
    values[0] = 'false'
    expect((await store.invoke(endpointId, 'GET')).payload).toEqual([{ flag: false }])
    expect(store.validate({ endpointId, payload: [{ flag: false }] }).valid).toBe(true)
    expect(store.validate({ endpointId, payload: [{ flag: 'false' }] }).valid).toBe(false)
  })
  it('does not signal missing diagnostics when only allowed additions exceed the limit', () => {
    const store = createMockStore()
    const { endpointId } = store.register({ name: 'nested', example: {} })
    const payload = Object.fromEntries(
      Array.from({ length: 201 }, (_, index) => ['key' + index, 0]),
    )
    expect(store.validate({ endpointId, payload })).toMatchObject({
      valid: true,
      truncated: false,
      warnings: [],
      mismatches: [],
    })
  })
})
