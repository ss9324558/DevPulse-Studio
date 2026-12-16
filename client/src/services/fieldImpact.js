import { fieldPath } from '../../../shared/contracts.js'
import { parseSource } from '../../../shared/parseSource.js'

const arrayMethods = new Set([
  'map',
  'filter',
  'forEach',
  'some',
  'every',
  'find',
  'findIndex',
  'flatMap',
])
const functions = new Set([
  'FunctionDeclaration',
  'FunctionExpression',
  'ArrowFunctionExpression',
  'ObjectMethod',
  'ClassMethod',
])
const wrappers = new Set([
  'TSAsExpression',
  'TSSatisfiesExpression',
  'TSNonNullExpression',
  'TSTypeAssertion',
  'ParenthesizedExpression',
])
const members = new Set(['MemberExpression', 'OptionalMemberExpression'])
const MAX_SITES = 20

function keyOf(node, computed) {
  if (!computed && node.type === 'Identifier') return node.name
  if (node.type === 'StringLiteral') return node.value
  if (node.type === 'NumericLiteral' && Number.isInteger(node.value)) return node.value
  return null
}

// A binding maps a local name to a canonical JSON path. A null binding shadows
// an outer alias, so a callback's unrelated parameter cannot inherit that path.
function traceFile(program, root, targets) {
  const hits = []
  const scopes = [new Map()]
  const rootName = root.split('.')[0]
  const rootPath = fieldPath('$', rootName)
  function lookup(name) {
    for (let i = scopes.length - 1; i >= 0; i--) {
      if (scopes[i].has(name)) return scopes[i].get(name)
    }
    return null
  }
  function record(path, node) {
    if (targets.has(path))
      hits.push({ path, line: node.loc.start.line, column: node.loc.start.column + 1 })
  }
  function child(base, key, node, read = true) {
    if (!base || key === null) return null
    const path = typeof key === 'number' ? base + '[*]' : fieldPath(base, key)
    if (read) record(path, node)
    return path
  }
  // Destructuring reads a field at its key and gives the local alias its path.
  function bind(pattern, path) {
    if (!pattern) return
    switch (pattern.type) {
      case 'Identifier':
        scopes.at(-1).set(pattern.name, path)
        break
      case 'AssignmentPattern':
        bind(pattern.left, path)
        walk(pattern.right)
        break
      case 'RestElement':
        bind(pattern.argument, null)
        break
      case 'ObjectPattern':
        for (const property of pattern.properties) {
          if (property.type === 'RestElement') bind(property, null)
          else
            bind(property.value, child(path, keyOf(property.key, property.computed), property.key))
        }
        break
      case 'ArrayPattern':
        pattern.elements.forEach((item, index) => {
          if (item) bind(item, child(path, index, item))
        })
    }
  }
  function visitFunction(node, itemPath = null) {
    scopes.push(new Map())
    node.params.forEach((param, i) => bind(param, i === 0 ? itemPath : null))
    walk(node.body)
    scopes.pop()
  }
  function walk(node, read = true) {
    if (!node) return null
    if (node.type === 'Identifier') {
      // The chosen root identifies an API object by name in each source file.
      return node.name === rootName ? rootPath : lookup(node.name)
    }
    if (wrappers.has(node.type)) return walk(node.expression, read)
    if (node.type.startsWith('TS')) return null
    if (members.has(node.type)) {
      const base = walk(node.object)
      const key = keyOf(node.property, node.computed)
      if (node.computed && key === null) walk(node.property)
      return child(base, key, node.property, read)
    }
    if (node.type === 'VariableDeclarator') {
      const path = walk(node.init)
      bind(node.id, path)
      return null
    }
    if (node.type === 'ForOfStatement') {
      const array = walk(node.right)
      scopes.push(new Map())
      const pattern = node.left.declarations?.[0]?.id ?? node.left
      bind(pattern, array ? array + '[*]' : null)
      walk(node.body)
      scopes.pop()
      return null
    }
    if (node.type === 'UnaryExpression' && node.operator === 'delete') {
      walk(node.argument, false)
      return null
    }
    if (node.type === 'AssignmentExpression') {
      walk(node.left, node.operator !== '=')
      walk(node.right)
      if (node.left.type === 'Identifier') scopes.at(-1).set(node.left.name, null)
      return null
    }
    if (functions.has(node.type)) {
      visitFunction(node)
      return null
    }
    if (node.type === 'CallExpression' || node.type === 'OptionalCallExpression') {
      const callee = node.callee
      if (members.has(callee.type) && arrayMethods.has(keyOf(callee.property, callee.computed))) {
        const array = walk(callee.object)
        const [callback, ...rest] = node.arguments
        if (callback && functions.has(callback.type))
          visitFunction(callback, array ? array + '[*]' : null)
        else walk(callback)
        for (const arg of rest) walk(arg)
        return null
      }
    }
    const block = node.type === 'BlockStatement'
    if (block) scopes.push(new Map())
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) {
        for (const entry of value) if (entry?.type) walk(entry)
      } else if (value?.type) walk(value)
    }
    if (block) scopes.pop()
    return null
  }
  walk(program)
  return hits
}

export function analyzeFields(changes, files, root) {
  if (root.length > 200) throw new Error('Use a response path of up to 200 characters.')
  if (!/^[a-zA-Z_$][\w$]*(?:\.[a-zA-Z_$][\w$]*)*$/.test(root))
    throw new Error('Enter a response variable such as response or res.data.')
  // Index the bounded comparison paths once. A source access performs one
  // exact lookup even when several changes are reported for the same field.
  const fields = new Map()
  const prefix = root.split('.').reduce(fieldPath, '$')
  for (const { path } of changes) {
    if (path !== '$') fields.set(prefix + path.slice(1), { path, count: 0, sites: [] })
  }
  const skipped = []
  let reads = 0,
    matchedFiles = 0
  for (const { name, text } of files) {
    try {
      const hits = traceFile(parseSource(name.toLowerCase(), text), root, fields)
      if (hits.length) matchedFiles++
      for (const { path, line, column } of hits) {
        const field = fields.get(path)
        field.count++
        reads++
        if (field.sites.length < MAX_SITES) field.sites.push({ file: name, line, column })
      }
    } catch (error) {
      if (!(error instanceof SyntaxError || error instanceof RangeError)) throw error
      // Parser messages can include source text. Retain only file and line.
      skipped.push({ file: name, line: error.loc?.line })
    }
  }
  const byPath = new Map(Array.from(fields.values(), (field) => [field.path, field]))
  const referenced = [...byPath.values()].filter((field) => field.count).length
  return {
    root,
    byPath,
    reads,
    referenced,
    matchedFiles,
    scanned: files.length - skipped.length,
    skipped,
  }
}
