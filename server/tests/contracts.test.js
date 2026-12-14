import { describe, it, expect } from 'vitest'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  compareResponses,
  regressionTest,
  exampleConfig,
  compatibilityReport,
  jsonSchema,
} from '../../client/src/services/compatibility.js'
import { inferContract } from '../../shared/contracts.js'
import { createApp } from '../src/app.js'
import { request } from './http.js'

const compare = (a, b) => compareResponses(JSON.stringify(a), JSON.stringify(b))
const examples = [
  ['user', { id: 32, email: 'sample@example.com', active: true }],
  ['shipment', { tracking: 'demo', delivery: { city: 'Pune', postalCode: 411001 } }],
  ['repository', { stars: 123, tree: [{ path: 'index.js', type: 'blob' }] }],
  ['invoice', { paid: false, total: { currency: 'INR', amount: 120 } }],
  ['health', { mockMode: true, status: 'ok', uptimeSeconds: 31 }],
  ['analysis', { sections: [{ title: 'Overview', severity: 'info' }], score: 80 }],
  ['build', { stages: [{ name: 'test', jobs: [{ passed: true }] }], branch: 'main' }],
  ['product', { price: 10.99, inventory: [{ available: 10 }] }],
  ['issue', { title: 'Report', labels: ['UI'], assignee: null }],
  ['booking', { seats: [1, 2], confirmed: true, flight: 'DEMO' }],
]

describe.each(examples)('%s response compatibility', (name, record) => {
  const field = Object.keys(record)[0]
  const wrap = (item) => ({ data: { [name]: [item] } })
  const path = '$.data.' + name + '[*].' + field
  const baseline = wrap(record)
  it('finds a required field removal', () => {
    const changed = { ...record }
    delete changed[field]
    expect(compare(baseline, wrap(changed)).changes).toEqual([
      expect.objectContaining({ impact: 'breaking', path, reason: 'Field removed' }),
    ])
  })
  it('finds a changed type', () => {
    const changed = { ...record, [field]: null }
    expect(compare(baseline, wrap(changed)).changes[0]).toMatchObject({
      impact: 'breaking',
      path,
      reason: 'Type changed',
    })
  })
  it('allows additional fields', () => {
    expect(compare(baseline, wrap({ ...record, extra: true })).totals).toEqual({
      breaking: 0,
      review: 0,
      added: 1,
    })
  })
  it('detects missing fields beyond the first item', () => {
    const changed = { ...record }
    delete changed[field]
    expect(compare(baseline, { data: { [name]: [record, changed] } }).changes[0]).toMatchObject({
      impact: 'breaking',
      path,
    })
  })
  it('ignores key order and array length', () => {
    const reordered = Object.fromEntries(Object.entries(record).reverse())
    expect(compare(baseline, { data: { [name]: [reordered, record] } }).changes).toEqual([])
  })
})

it('distinguishes empty arrays, optional fields, mixed types and keys containing punctuation', () => {
  const previous = [{ id: 1, 'order.id': 'a' }, { id: null }]
  expect(compare(previous, [{ id: null }]).totals).toEqual({ breaking: 0, review: 2, added: 0 })
  expect(compare(previous, []).changes[0].impact).toBe('review')
  expect(compare([], previous).changes[0].impact).toBe('review')
  expect(compare(previous, [{ id: 1, 'order.id': false }]).changes[0].path).toBe('$[*]["order.id"]')
  expect(compare(null, {}).totals.breaking).toBe(1)
  expect(compare(JSON.parse('{"__proto__":1}'), {}).totals.breaking).toBe(1)
})
it('prioritizes breaking changes in bounded reports', () => {
  const extra = Object.fromEntries(Array.from({ length: 210 }, (_, i) => ['extra' + i, 1]))
  const result = compare({ nested: {}, missing: 1 }, { nested: extra })
  expect(result.changes).toHaveLength(200)
  expect(result.truncated).toBe(true)
  expect(result.totals).toEqual({ breaking: 1, review: 0, added: 210 })
  expect(result.changes[0].path).toBe('$.missing')
  expect(compatibilityReport(result)).toContain('$.missing')
})
it('exports optional and nullable nested fields in the baseline schema', () => {
  const schema = jsonSchema(inferContract([{ id: 1, name: 'Avery' }, { id: null }]))
  expect(schema).toEqual({
    type: 'array',
    items: {
      type: 'object',
      required: ['id'],
      properties: {
        id: { type: ['number', 'null'] },
        name: { type: 'string' },
      },
    },
  })
})
it('checks invalid JSON, UTF-8 byte limits and maximum depth', () => {
  expect(() => compareResponses('{}', '{')).toThrow('Proposed response')
  expect(() => compareResponses('界'.repeat(350000), '{}')).toThrow('1 MiB')
  expect(() => inferContract(JSON.parse('['.repeat(65) + '0' + ']'.repeat(65)))).toThrow('depth')
  expect(() => exampleConfig({ items: Array(20000).fill('') })).toThrow('100 KiB')
})
it('exports a runnable test with no original scalar values', async () => {
  const original = { orders: [{ id: 1, note: 'private fixture' }] }
  const code = regressionTest(inferContract(original))
  expect(code).not.toContain('private fixture')
  const cwd = mkdtempSync(join(tmpdir(), 'devpulse-contract-'))
  try {
    writeFileSync(join(cwd, 'compatibility.test.mjs'), code)
    function run(response) {
      writeFileSync(join(cwd, 'response.json'), JSON.stringify(response))
      return promisify(execFile)(
        process.execPath,
        [
          '--test',
          '--experimental-test-isolation=none',
          '--test-reporter=tap',
          '--test-reporter-destination=report.tap',
          'compatibility.test.mjs',
        ],
        { cwd },
      )
    }
    await run({ ...original, extra: true })
    expect(readFileSync(join(cwd, 'report.tap'), 'utf8')).toContain('pass 1')
    await expect(run({ orders: [{ id: 'wrong' }] })).rejects.toMatchObject({ code: 1 })
    expect(readFileSync(join(cwd, 'report.tap'), 'utf8')).toContain('Type changed')
  } finally {
    rmSync(cwd, { recursive: true, force: true })
  }
})

it('round-trips a nested analysis response through registration, calls and contract checks', async () => {
  const app = createApp({ env: {} })
  const post = (path, body) => request(app, { method: 'POST', path, body })
  const { body: analysis } = await post('/api/analyze', {
    module: 'log-analyzer',
    primaryInput: 'ETIMEDOUT',
  })
  const config = JSON.parse(exampleConfig(analysis))
  expect(config.example.summary).toBe('sample')
  const registered = await post('/api/mock/register', config)
  expect(registered.status).toBe(201)
  const { url, endpointId } = registered.body
  const live = await request(app, { path: url })
  expect(live.body).toEqual(config.example)
  const validate = async (payload) =>
    (await post('/api/mock/validate', { endpointId, payload })).body
  expect((await validate({ ...analysis, newField: 42 })).valid).toBe(true)
  expect((await validate(live.body)).valid).toBe(true)
  delete analysis.sections[1].content
  expect(await validate(analysis)).toMatchObject({
    valid: false,
    mismatches: [{ path: '$.sections[*].content' }],
  })
  expect((await post('/api/mock/register', { ...config, count: 1 })).status).toBe(400)
  expect((await post('/api/mock/register', { ...config, example: 'invalid' })).status).toBe(400)
  expect(
    (await post('/api/mock/register', { ...config, example: Array(15000).fill('') })).status,
  ).toBe(400)
})
