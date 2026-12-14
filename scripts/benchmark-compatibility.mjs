import assert from 'node:assert/strict'
import { compareContracts, inferContract } from '../shared/contracts.js'

function fixture(changed) {
  const orders = Array.from({ length: 12000 }, (_, id) => ({
    id,
    total: 49.99,
    customer: { active: true, region: 'EU' },
    items: [1, 2, 3],
  }))
  if (changed) {
    delete orders[100].customer.active
    orders.at(-1).total = '49.99'
  }
  const json = JSON.stringify({ orders })
  assert.ok(json.length <= 1024 * 1024)
  return json.padEnd(1024 * 1024)
}
const before = fixture(false)
const after = fixture(true)
const times = []
for (let i = 0; i < 10; i++) {
  const start = performance.now()
  const baseline = inferContract(JSON.parse(before))
  const current = inferContract(JSON.parse(after))
  const result = compareContracts(baseline, current)
  times.push(performance.now() - start)
  assert.equal(result.totals.breaking, 2)
}
times.sort((a, b) => a - b)
console.log('Two 1 MiB inputs, 12,000 orders each, 10 runs, both changes detected every run')
console.log(
  'Median ms',
  ((times[4] + times[5]) / 2).toFixed(2),
  'Maximum ms',
  times.at(-1).toFixed(2),
)
