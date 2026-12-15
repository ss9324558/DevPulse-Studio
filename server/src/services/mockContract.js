import { randomInt, randomUUID } from 'node:crypto'
import { REQUEST_LIMIT_BYTES, MOCK_ROWS } from '../../../shared/limits.js'
import {
  compareContracts,
  inferContract,
  mockShape,
  fieldPath,
  MAX_CHANGES,
} from '../../../shared/contracts.js'
import { ServiceError } from './serviceError.js'
const invalid = (message) => new ServiceError(400, 'INVALID_INPUT', message)
// Longest JSON representation each generator can emit under the current schema.
const largestValues = {
  uuid: 'x'.repeat(36),
  fullName: 'Avery Morgan',
  email: 'developer.999999@example.com',
  string: 'sample-999999',
  number: 9999,
  boolean: false,
  date: '2000-01-01T00:00:00.000Z',
}
const jsonBytes = (value) => Buffer.byteLength(JSON.stringify(value))
const envelopeBytes = jsonBytes({ endpointId: largestValues.uuid, payload: [] })
const methods = new Set(['GET', 'POST', 'PUT', 'PATCH', 'DELETE'])
const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)

export function compileMock(body) {
  if (!isObject(body)) throw invalid('Endpoint configuration must be an object')
  if (typeof body.name !== 'string' || !/^[a-zA-Z0-9_-]{1,60}$/.test(body.name))
    throw invalid('name must contain 1–60 letters, digits, underscores or hyphens')
  const method = body.method ?? 'GET',
    count = body.count ?? 1,
    statusCode = body.statusCode ?? 200,
    delayMs = body.delayMs ?? 0
  if (!methods.has(method)) throw invalid('method must be GET, POST, PUT, PATCH or DELETE')
  if (!Number.isInteger(count) || count < 1 || count > MOCK_ROWS)
    throw invalid('count must be an integer from 1 to 100')
  if (
    !Number.isInteger(statusCode) ||
    statusCode < 200 ||
    statusCode > 599 ||
    [204, 205, 304].includes(statusCode)
  )
    throw invalid(
      'statusCode must be 200–599 and support a JSON body (204, 205 and 304 are excluded)',
    )
  if (typeof delayMs !== 'number' || !Number.isFinite(delayMs))
    throw invalid('delayMs must be a finite number')
  const settings = {
    name: body.name,
    method,
    statusCode,
    delayMs: Math.round(Math.max(0, Math.min(5000, delayMs))),
  }
  if (Object.hasOwn(body, 'example')) {
    if (body.schema !== undefined || body.count !== undefined)
      throw invalid('Use example alone to define the response shape and array lengths.')
    if (!isObject(body.example) && !Array.isArray(body.example))
      throw invalid('example must be a JSON object or array')
    const contract = contractFor(body.example)
    const example = mockShape(body.example)
    if (jsonBytes({ endpointId: largestValues.uuid, payload: example }) > REQUEST_LIMIT_BYTES)
      throw invalid('Generated example exceeds the 100 KiB validation limit.')
    return { ...settings, example, contract }
  }
  return { ...settings, count, fields: compileFields(body.schema, count) }
}

// Compile once per registration. The map preserves field order for generation
// and supports membership checks for unexpected keys during validation.
function compileFields(schema, count) {
  if (!isObject(schema)) throw invalid('schema must contain 1–50 flat fields')
  const entries = Object.entries(schema)
  if (!entries.length || entries.length > 50) throw invalid('schema must contain 1–50 flat fields')
  const fields = new Map()
  let rowBytes = 2 // Opening and closing braces
  for (const [key, type] of entries) {
    if (
      !/^[a-zA-Z_][a-zA-Z0-9_]{0,59}$/.test(key) ||
      ['__proto__', 'constructor', 'prototype'].includes(key)
    )
      throw invalid('schema contains an unsupported field name')
    const validEnum =
      Array.isArray(type) &&
      type.length > 0 &&
      type.length <= 30 &&
      type.every(
        (value) =>
          ['string', 'number', 'boolean'].includes(typeof value) &&
          (typeof value !== 'number' || Number.isFinite(value)) &&
          (typeof value !== 'string' || value.length <= 200),
      )
    if (!validEnum && (typeof type !== 'string' || !Object.hasOwn(largestValues, type)))
      throw invalid(`Unsupported schema type for field ${key}`)
    // Keep duplicate enum choices for generation while indexing membership once.
    fields.set(
      key,
      validEnum ? { type: 'enum member', choices: [...type], allowed: new Set(type) } : { type },
    )
    const valueBytes = validEnum ? Math.max(...type.map(jsonBytes)) : jsonBytes(largestValues[type])
    // Count the colon and a trailing comma per field. The final comma separates rows.
    rowBytes += jsonBytes(key) + 2 + valueBytes
  }
  if (envelopeBytes + count * rowBytes - 1 > REQUEST_LIMIT_BYTES)
    throw invalid(
      'Generated data can exceed the 100 KiB validation limit. Reduce count or field sizes.',
    )
  return fields
}

function valueFor({ type, choices }, clock) {
  if (choices) return choices[randomInt(choices.length)]
  switch (type) {
    case 'uuid':
      return randomUUID()
    case 'fullName':
      return `${['Avery', 'Priya', 'Sam', 'Mina', 'Arjun'][randomInt(5)]} ${['Patel', 'Chen', 'Morgan', 'Singh', 'Lee'][randomInt(5)]}`
    case 'email':
      return `developer.${randomInt(1_000_000)}@example.com`
    case 'string':
      return `sample-${randomInt(1_000_000)}`
    case 'number':
      return randomInt(10_000)
    case 'boolean':
      return randomInt(2) === 1
    case 'date':
      return new Date(clock()).toISOString()
  }
}
function matches(value, { type, allowed }) {
  if (allowed) return allowed.has(value)
  if (type === 'number') return typeof value === 'number' && Number.isFinite(value)
  if (type === 'boolean') return typeof value === 'boolean'
  if (typeof value !== 'string') return false
  if (type === 'uuid')
    return /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
  if (type === 'email') return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
  if (type === 'date')
    return /^\d{4}-\d{2}-\d{2}T/.test(value) && Number.isFinite(Date.parse(value))
  return true
}

// Callers may edit generated responses without changing the stored fixture.
export function generatePayload(entry, clock) {
  if (entry.contract) return structuredClone(entry.example)
  return Array.from({ length: entry.count }, () => {
    const row = {}
    for (const [key, field] of entry.fields) row[key] = valueFor(field, clock)
    return row
  })
}

function contractFor(value) {
  try {
    return inferContract(value)
  } catch (error) {
    throw invalid(error.message)
  }
}

export function checkPayload(entry, payload) {
  if (!entry.contract) return checkRows(entry, payload)
  if (payload === undefined) throw invalid('payload is required')
  const { changes, totals } = compareContracts(entry.contract, contractFor(payload))
  const mismatches = changes.filter((change) => change.impact === 'breaking')
  const warnings = changes.filter((change) => change.impact === 'review')
  // Additions are allowed and never appear in the validation panel.
  return {
    valid: totals.breaking === 0,
    mismatches,
    warnings,
    truncated: totals.breaking + totals.review > MAX_CHANGES,
  }
}

function describe(value) {
  if (value === undefined) return 'missing'
  if (value === null) return 'null'
  return Array.isArray(value) ? 'array' : typeof value
}

function checkRows({ fields, count }, payload) {
  const mismatches = []
  let truncated = false
  function mismatch(path, expected, actual) {
    if (mismatches.length === MAX_CHANGES) {
      truncated = true
      return
    }
    mismatches.push({ path, expected, actual })
  }
  if (!Array.isArray(payload)) {
    mismatch('$', 'array of ' + count + ' records', describe(payload))
  } else {
    if (payload.length !== count) mismatch('$.length', String(count), String(payload.length))
    // Configuration permits at most 100 rows. Extra rows already fail the length
    // check, so report skipped rows without traversing arbitrary extra payloads.
    for (let i = 0; i < Math.min(payload.length, MOCK_ROWS) && !truncated; i++) {
      const record = payload[i]
      const path = '$[' + i + ']'
      if (!isObject(record)) {
        mismatch(path, 'object', describe(record))
        continue
      }
      for (const [key, field] of fields) {
        const value = Object.hasOwn(record, key) ? record[key] : undefined
        if (!matches(value, field)) mismatch(fieldPath(path, key), field.type, describe(value))
      }
      for (const key of Object.keys(record)) {
        if (truncated) break
        if (!fields.has(key))
          mismatch(fieldPath(path, key), 'no extra fields', describe(record[key]))
      }
    }
    if (payload.length > MOCK_ROWS) truncated = true
  }
  return { valid: mismatches.length === 0, mismatches, truncated }
}
