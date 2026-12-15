// This file is embedded verbatim in downloaded Node tests. Keep it dependency-free.
export const MAX_CHANGES = 200

// Each node represents all observations at a path, including every item in an array.
// A null-prototype dictionary treats names like "constructor" as ordinary JSON keys.
// Arrays preserve the first-seen type order and serialize directly into test fixtures.
function node() {
  return { types: [], objects: 0, fields: Object.create(null), items: null }
}

export function inferContract(value) {
  const root = node()
  function observe(schema, sample, depth) {
    if (depth > 64) throw new Error('JSON exceeds the maximum depth of 64.')
    const type = sample === null ? 'null' : Array.isArray(sample) ? 'array' : typeof sample
    if (type === 'number' && !Number.isFinite(sample)) throw new Error('Numbers must be finite.')
    if (!schema.types.includes(type)) schema.types.push(type)
    if (type === 'array') {
      for (const item of sample) {
        schema.items ??= node()
        observe(schema.items, item, depth + 1)
      }
    }
    if (type === 'object') {
      schema.objects++
      for (const [key, item] of Object.entries(sample)) {
        const field = (schema.fields[key] ??= { present: 0, schema: node() })
        field.present++
        observe(field.schema, item, depth + 1)
      }
    }
  }
  observe(root, value, 0)
  return root
}

export function fieldPath(path, key) {
  return /^[a-zA-Z_$][\w$]*$/.test(key) ? path + '.' + key : path + '[' + JSON.stringify(key) + ']'
}

export function compareContracts(baseline, current) {
  // Bound each priority independently so a later break can displace an earlier addition.
  // Always count the full traversal, even when the visible report is already full.
  const groups = { breaking: [], review: [], added: [] }
  const totals = { breaking: 0, review: 0, added: 0 }
  function report(impact, path, reason, before, after) {
    totals[impact]++
    if (groups[impact].length < MAX_CHANGES)
      groups[impact].push({ impact, path, reason, before, after })
  }
  const describe = (schema) => schema.types.join(' | ')
  function visit(oldNode, newNode, path) {
    if (newNode.types.some((type) => !oldNode.types.includes(type))) {
      report('breaking', path, 'Type changed', describe(oldNode), describe(newNode))
    } else if (oldNode.types.length !== newNode.types.length) {
      report('review', path, 'Fewer types observed', describe(oldNode), describe(newNode))
    }
    if (oldNode.objects && newNode.objects) {
      for (const [key, field] of Object.entries(oldNode.fields)) {
        const next = newNode.fields[key]
        const child = fieldPath(path, key)
        // Only objects can contribute a field. Nulls in mixed arrays must not
        // turn an otherwise required key into an optional one.
        const required = field.present === oldNode.objects
        if (!next) {
          report(
            required ? 'breaking' : 'review',
            child,
            required ? 'Field removed' : 'Optional field absent',
            describe(field.schema),
            'missing',
          )
          continue
        }
        if (required && next.present < newNode.objects) {
          report('breaking', child, 'Missing in some records', 'required', 'optional')
        }
        visit(field.schema, next.schema, child)
      }
      for (const [key, field] of Object.entries(newNode.fields)) {
        if (!Object.hasOwn(oldNode.fields, key))
          report('added', fieldPath(path, key), 'Field added', 'missing', describe(field.schema))
      }
    }
    if (oldNode.types.includes('array') && newNode.types.includes('array')) {
      if (oldNode.items && newNode.items) visit(oldNode.items, newNode.items, path + '[*]')
      else
        report(
          'review',
          path + '[*]',
          'Empty array limits comparison',
          oldNode.items ? describe(oldNode.items) : 'unknown',
          newNode.items ? describe(newNode.items) : 'unknown',
        )
    }
  }
  visit(baseline, current, '$')
  const changes = [...groups.breaking, ...groups.review, ...groups.added].slice(0, MAX_CHANGES)
  return {
    changes,
    totals,
    truncated: Object.values(totals).reduce((sum, count) => sum + count, 0) > changes.length,
  }
}

// Keep structure and optional fields without retaining example scalar values.
export function mockShape(value) {
  if (Array.isArray(value)) return value.map(mockShape)
  if (value === null) return null
  if (typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, mockShape(item)]))
  }
  if (typeof value === 'string') return 'sample'
  if (typeof value === 'number') return 1
  return true
}
