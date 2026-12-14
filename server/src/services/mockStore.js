import { randomInt, randomUUID } from 'node:crypto'
import { REQUEST_LIMIT_BYTES } from '../../../shared/limits.js'
import { compareContracts, inferContract, mockShape } from '../../../shared/contracts.js'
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

function validateConfig(body) {
  if (!isObject(body)) throw invalid('Endpoint configuration must be an object')
  if (typeof body.name !== 'string' || !/^[a-zA-Z0-9_-]{1,60}$/.test(body.name))
    throw invalid('name must contain 1–60 letters, digits, underscores or hyphens')
  const method = body.method ?? 'GET',
    count = body.count ?? 1,
    statusCode = body.statusCode ?? 200,
    delayMs = body.delayMs ?? 0
  if (!methods.has(method)) throw invalid('method must be GET, POST, PUT, PATCH or DELETE')
  if (!Number.isInteger(count) || count < 1 || count > 100)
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
    let contract
    try {
      contract = inferContract(body.example)
    } catch (error) {
      throw invalid(error.message)
    }
    const example = mockShape(body.example)
    if (jsonBytes({ endpointId: largestValues.uuid, payload: example }) > REQUEST_LIMIT_BYTES)
      throw invalid('Generated example exceeds the 100 KiB validation limit.')
    return { ...settings, example, contract }
  }
  if (
    !isObject(body.schema) ||
    !Object.keys(body.schema).length ||
    Object.keys(body.schema).length > 50
  )
    throw invalid('schema must contain 1–50 flat fields')
  let rowBytes = 2 // Opening and closing braces
  for (const [key, type] of Object.entries(body.schema)) {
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
    const valueBytes = validEnum ? Math.max(...type.map(jsonBytes)) : jsonBytes(largestValues[type])
    // Count the colon and a trailing comma per field. The final comma separates rows.
    rowBytes += jsonBytes(key) + 2 + valueBytes
  }
  if (envelopeBytes + count * rowBytes - 1 > REQUEST_LIMIT_BYTES)
    throw invalid(
      'Generated data can exceed the 100 KiB validation limit. Reduce count or field sizes.',
    )
  const schema = structuredClone(body.schema)
  return { ...settings, count, schema, fields: Object.entries(schema) }
}

// Native generators keep the demo usable offline. Faker can be substituted at
// this boundary when its official package is available.
function valueFor(type, clock) {
  if (Array.isArray(type)) return type[randomInt(type.length)]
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
function matches(value, type) {
  if (Array.isArray(type)) return type.includes(value)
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

export function createMockStore({
  clock = Date.now,
  ttlMs = 30 * 60 * 1000,
  capacity = 100,
  sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
} = {}) {
  const entries = new Map()
  function get(id) {
    const entry = entries.get(id)
    if (!entry || entry.expiresAt <= clock()) {
      entries.delete(id)
      throw new ServiceError(404, 'NOT_FOUND', 'Mock endpoint was not found or has expired')
    }
    return entry
  }
  return {
    register(body) {
      const config = validateConfig(body)
      const now = clock()
      for (const [id, entry] of entries) if (entry.expiresAt <= now) entries.delete(id)
      if (entries.size >= capacity)
        throw new ServiceError(429, 'RATE_LIMITED', 'Maximum active mock endpoints reached')
      const id = randomUUID(),
        expiresAt = now + ttlMs
      entries.set(id, { ...config, expiresAt, hits: 0 })
      return {
        success: true,
        endpointId: id,
        url: `/api/mock/live/${id}`,
        expiresAt: new Date(expiresAt).toISOString(),
      }
    },
    async invoke(id, method) {
      const entry = get(id)
      if (entry.method !== method)
        throw new ServiceError(405, 'INVALID_INPUT', `Endpoint requires ${entry.method}`, {
          allowedMethod: entry.method,
        })
      const start = performance.now()
      await sleep(entry.delayMs)
      // Re-check after delay so deleted or expired endpoints cannot respond.
      if (get(id) !== entry)
        throw new ServiceError(404, 'NOT_FOUND', 'Mock endpoint is unavailable')
      entry.hits += 1
      const payload = entry.contract
        ? structuredClone(entry.example)
        : Array.from({ length: entry.count }, () => {
            const row = {}
            for (const [key, type] of entry.fields) row[key] = valueFor(type, clock)
            return row
          })
      return {
        payload,
        statusCode: entry.statusCode,
        hits: entry.hits,
        latencyMs: Math.round(performance.now() - start),
      }
    },
    validate(body) {
      if (!isObject(body) || typeof body.endpointId !== 'string')
        throw invalid('endpointId is required')
      const entry = get(body.endpointId)
      const start = performance.now(),
        mismatches = []
      if (entry.contract) {
        if (!Object.hasOwn(body, 'payload')) throw invalid('payload is required')
        let current
        try {
          current = inferContract(body.payload)
        } catch (error) {
          throw invalid(error.message)
        }
        const { changes, totals, truncated } = compareContracts(entry.contract, current)
        return {
          success: true,
          valid: totals.breaking === 0,
          mismatches: changes.filter((change) => change.impact === 'breaking'),
          warnings: changes.filter((change) => change.impact === 'review'),
          truncated,
          latencyMs: Math.round((performance.now() - start) * 1000) / 1000,
          hits: entry.hits,
        }
      }
      const mismatch = (path, expected, value) => {
        if (mismatches.length < 200)
          mismatches.push({
            path,
            expected,
            actual:
              value === undefined
                ? 'missing'
                : value === null
                  ? 'null'
                  : Array.isArray(value)
                    ? 'array'
                    : typeof value,
          })
      }
      if (!Array.isArray(body.payload))
        mismatch('$', `array of ${entry.count} records`, body.payload)
      else {
        if (body.payload.length !== entry.count)
          mismatch('$.length', String(entry.count), body.payload.length)
        body.payload.slice(0, 100).forEach((record, index) => {
          if (!isObject(record)) return mismatch(`$[${index}]`, 'object', record)
          for (const [key, type] of entry.fields)
            if (!matches(record[key], type))
              mismatch(
                `$[${index}].${key}`,
                Array.isArray(type) ? 'enum member' : type,
                record[key],
              )
          for (const key of Object.keys(record))
            if (!Object.hasOwn(entry.schema, key))
              mismatch(`$[${index}].${key}`, 'no extra fields', record[key])
        })
      }
      return {
        success: true,
        valid: mismatches.length === 0,
        mismatches,
        latencyMs: Math.round((performance.now() - start) * 1000) / 1000,
        hits: entry.hits,
      }
    },
    delete(id) {
      get(id)
      entries.delete(id)
      return { success: true }
    },
  }
}
