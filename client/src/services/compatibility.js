import { compareContracts, inferContract, mockShape } from '../../../shared/contracts.js'
import contractSource from '../../../shared/contracts.js?raw'
import { REQUEST_LIMIT_BYTES } from '../../../shared/limits.js'

const bytes = (text) => new TextEncoder().encode(text).length
export function parseInput(text, label) {
  if (bytes(text) > 1024 * 1024) throw new Error(label + ' exceeds 1 MiB.')
  try {
    return JSON.parse(text)
  } catch (error) {
    const position = error.message.match(/position (\d+)/)?.[1]
    const location = error.message.match(/line \d+ column \d+/i)?.[0]
    const prefix = text.slice(0, position === undefined ? text.length : Number(position))
    const point =
      location ||
      (position !== undefined || /end of JSON/i.test(error.message)
        ? 'line ' +
          prefix.split('\n').length +
          ' column ' +
          (prefix.length - prefix.lastIndexOf('\n'))
        : '')
    throw new Error(
      label +
        ' must be valid JSON' +
        (point ? ' at ' + point : '') +
        '. Check quotes, commas and brackets.',
    )
  }
}
function contract(text, label) {
  const original = parseInput(text, label)
  try {
    return { original, shape: inferContract(original) }
  } catch (error) {
    throw new Error(label + ' · ' + error.message)
  }
}

export function compareResponses(previous, proposed) {
  const { original, shape: baseline } = contract(previous, 'Previous response')
  const { shape: current } = contract(proposed, 'Proposed response')
  return { ...compareContracts(baseline, current), baseline, original }
}

export function exampleConfig(original) {
  if (original === null || typeof original !== 'object')
    throw new Error('Mock endpoints require an object or array.')
  const example = mockShape(original)
  const config = JSON.stringify({ name: 'baseline', method: 'GET', example })
  const validation = JSON.stringify({ endpointId: 'x'.repeat(36), payload: example })
  if (Math.max(bytes(config), bytes(validation)) > REQUEST_LIMIT_BYTES)
    throw new Error('This shape exceeds the 100 KiB mock limit. Use a smaller example.')
  return config
}

export function jsonSchema(node) {
  const schema = { type: node.types.length === 1 ? node.types[0] : node.types }
  if (node.objects) {
    const fields = Object.entries(node.fields)
    schema.properties = Object.fromEntries(
      fields.map(([key, field]) => [key, jsonSchema(field.schema)]),
    )
    schema.required = fields
      .filter(([, field]) => field.present === node.objects)
      .map(([key]) => key)
  }
  if (node.items) schema.items = jsonSchema(node.items)
  return schema
}

export function compatibilityReport({ changes, totals, truncated }) {
  const summary = `${totals.breaking} potentially breaking, ${totals.review} for review, ${totals.added} added.`
  const rows = changes.map(
    ({ path, reason, before, after }) =>
      '    ' + JSON.stringify(path) + '  ' + reason + '  ' + before + ' → ' + after,
  )
  return [
    '# API compatibility',
    '',
    summary,
    'Required fields appeared in every baseline object at that path.',
    '',
    ...rows,
    truncated ? '\nShowing the first 200 changes by impact.' : '',
  ].join('\n')
}

export function regressionTest(baseline) {
  // A JSON string literal preserves arbitrary field names as data in the generated module.
  const encoded = JSON.stringify(JSON.stringify(baseline))
  return `// Save the response under test as response.json beside this file.
// Run node --test compatibility.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

${contractSource}

const baseline = JSON.parse(${encoded})
test('API preserves the baseline response shape', async (context) => {
  const response = JSON.parse(await readFile(new URL('./response.json', import.meta.url), 'utf8'))
  const { totals, changes } = compareContracts(baseline, inferContract(response))
  if (totals.review) context.diagnostic(totals.review + ' changes need review')
  assert.equal(totals.breaking, 0, JSON.stringify(changes.filter(change => change.impact === 'breaking'), null, 2))
})
`
}
