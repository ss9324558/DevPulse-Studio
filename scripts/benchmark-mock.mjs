import assert from 'node:assert/strict'
import { createMockStore } from '../server/src/services/mockStore.js'
import { mockSchemaSample } from '../shared/samples.js'

const calls = 100
const workloads = [
  mockSchemaSample,
  {
    name: 'max-fields',
    count: 100,
    schema: Object.fromEntries(Array.from({ length: 50 }, (_, i) => ['f' + i, 'number'])),
  },
  {
    name: '100-KiB',
    count: 97,
    schema: { id: 'uuid', ['k'.repeat(60)]: ['界'.repeat(200)], quote: ['"'.repeat(166)] },
  },
]

async function measure(config, endpoints, concurrency) {
  const store = createMockStore()
  const ids = Array.from({ length: endpoints }, () => store.register(config).endpointId)
  const endpointId = ids.at(-1)
  const timings = []
  const hits = new Set()
  let lastPayload
  async function caller() {
    for (let i = 0; i < calls / concurrency; i++) {
      const start = performance.now()
      const result = await store.invoke(endpointId, 'GET')
      timings.push(performance.now() - start)
      hits.add(result.hits)
      lastPayload = result.payload
    }
  }
  const start = performance.now()
  await Promise.all(Array.from({ length: concurrency }, caller))
  const elapsed = performance.now() - start
  assert.deepEqual(hits, new Set(Array.from({ length: calls }, (_, i) => i + 1)))
  const validation = store.validate({ endpointId, payload: lastPayload })
  assert.equal(validation.valid, true)
  assert.equal(validation.hits, calls)
  for (const id of ids) store.delete(id)
  timings.sort((a, b) => a - b)
  return {
    schema: config.name,
    endpoints,
    delayMs: config.delayMs,
    concurrency,
    p50Ms: timings[49].toFixed(2),
    p95Ms: timings[94].toFixed(2),
    callsPerSecond: Math.round((1000 * calls) / elapsed),
    hits: validation.hits,
  }
}

// Keep HTTP, rate limiting, validation and explicit garbage collection outside the timed section.
const results = []
for (const workload of workloads) {
  for (const endpoints of [1, 50, 100]) {
    for (const delayMs of [0, 5]) {
      for (const concurrency of [1, 20]) {
        const row = await measure({ ...workload, delayMs }, endpoints, concurrency)
        globalThis.gc()
        results.push({ ...row, heapMiB: (process.memoryUsage().heapUsed / 2 ** 20).toFixed(2) })
      }
    }
  }
}
console.table(results)
