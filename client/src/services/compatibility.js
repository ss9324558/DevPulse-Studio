import {
  MAX_CHANGES,
  compareContracts,
  inferContract,
  mockShape,
} from '../../../shared/contracts.js'
import contractSource from '../../../shared/contracts.js?raw'
import { REQUEST_LIMIT_BYTES } from '../../../shared/limits.js'

import { bytes, parseInput } from './jsonInput.js'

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

// Source code and response values are excluded from the exported report.
// Indent JSON-escaped names so arbitrary filenames cannot introduce Markdown.
function fieldReport(impact) {
  if (!impact) return []
  const lines = [
    '',
    '## Potential field references',
    '',
    (impact.sample ? 'Sample code. ' : '') +
      impact.scanned +
      ' files scanned. ' +
      impact.reads +
      ' possible reads in ' +
      impact.matchedFiles +
      ' files.',
    'Verify each caller. Dynamic access and cross-function data flow can be missed.',
    '',
    '    Response root ' + JSON.stringify(impact.root),
  ]
  for (const field of impact.byPath.values()) {
    lines.push('    ' + JSON.stringify(field.path) + ' · ' + field.count + ' reads')
    for (const { file, line, column } of field.sites)
      lines.push('      ' + JSON.stringify(file) + ':' + line + ':' + column)
    if (field.count > field.sites.length) lines.push('      Additional locations omitted.')
  }
  for (const { file, line } of impact.skipped)
    lines.push('    Skipped ' + JSON.stringify(file) + (line ? ' at line ' + line : ''))
  return lines
}
export function compatibilityReport({ changes, totals, truncated }, impact) {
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
    ...fieldReport(impact),
    truncated ? '\nShowing the first ' + MAX_CHANGES + ' changes by impact.' : '',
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
