import { expect, it } from 'vitest'
import { analyzeFields } from '../../client/src/services/fieldImpact.js'
import { compareResponses, compatibilityReport } from '../../client/src/services/compatibility.js'
import { modules } from '../../shared/samples.js'

const sample = modules['api-compare']
const report = compareResponses(sample.sample, sample.secondarySample)
const scan = (text, root = 'response') =>
  analyzeFields(report.changes, [{ name: 'consumer.tsx', text }], root)

it('matches exact paths through optional access, brackets, aliases and nested destructuring', () => {
  const impact = scan(
    [
      'const account = response?.user!',
      'const id = account["id"]',
      'const { user: { name: label, email } } = response',
      'const view = <div>{label}</div>',
    ].join('\n'),
  )
  expect(impact).toMatchObject({ reads: 3, matchedFiles: 1, referenced: 3 })
  expect(impact.byPath.get('$.user.id').sites).toEqual([
    { file: 'consumer.tsx', line: 2, column: 20 },
  ])
  expect(impact.byPath.get('$.user.name').sites[0].line).toBe(3)
})
it('distinguishes the response root, shadowed aliases, writes, strings, types and dynamic keys', () => {
  const impact = scan(
    [
      'const customer = res.data.user',
      'function other(customer: User) {return customer.id}',
      'const message = "res.data.user.email"',
      '// res.data.user.name',
      'res.data.user.id = 3',
      'res.data.user[key]',
      'res.other.user.email',
      'res.data.user.identity',
      'type User = {id: string}',
      'customer.name',
    ].join('\n'),
    'res.data',
  )
  expect(impact.reads).toBe(1)
  expect(impact.byPath.get('$.user.name').count).toBe(1)
})
it('resolves indexed reads, callback aliases, for-of and array destructuring to the wildcard path', () => {
  const impact = scan(
    [
      'response.orders[12].currency',
      'response.orders.map(order => order?.currency)',
      'response.orders.forEach(({currency}) => use(currency))',
      'for (const order of response.orders) use(order.currency)',
      'const [first] = response.orders',
      'first.currency',
    ].join('\n'),
  )
  expect(impact.byPath.get('$.orders[*].currency').count).toBe(5)
})
it('uses the comparison engine spelling for punctuation and prototype keys', () => {
  const diff = compareResponses('{"order.id":3,"__proto__":false}', '{}')
  const impact = analyzeFields(
    diff.changes,
    [{ name: 'test.js', text: 'data["order.id"]; data.__proto__; data.order.id' }],
    'data',
  )
  expect(impact.reads).toBe(2)
  expect(impact.byPath.get('$["order.id"]').count).toBe(1)
})
it('keeps valid files and exports locations without source or parser excerpts', () => {
  const impact = analyzeFields(
    report.changes,
    [
      { name: 'valid.jsx', text: 'const message = "private fixture"; response.user.id' },
      { name: 'invalid.ts', text: 'const invalid = ; // private fixture' },
    ],
    'response',
  )
  expect(impact.skipped).toEqual([{ file: 'invalid.ts', line: 1 }])
  expect(impact.scanned).toBe(1)
  const markdown = compatibilityReport(report, impact)
  expect(markdown).toContain('valid.jsx')
  expect(markdown).toContain('Skipped "invalid.ts" at line 1')
  expect(markdown).not.toContain('private fixture')
  expect(markdown).not.toContain('Avery')
})
it('caps locations and counts the same field once per read across duplicate change reasons', () => {
  const impact = analyzeFields(
    [...report.changes, ...report.changes],
    [{ name: 'app.js', text: 'response.user.name;'.repeat(90) }],
    'response',
  )
  expect(impact.reads).toBe(90)
  expect(impact.byPath.get('$.user.name').sites).toHaveLength(20)
  expect(compatibilityReport(report, impact)).toContain('Additional locations omitted.')
})
it('refuses expressions as response roots', () => {
  expect(() => scan('read()', 'load()')).toThrow('response variable')
})
