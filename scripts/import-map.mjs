import { parse } from '@babel/parser'
import { posix } from 'node:path'

const extensions = ['.js', '.jsx', '.ts', '.tsx', '.mjs', '.cjs', '.mts', '.cts']
const suffixes = ['', ...extensions, ...extensions.map((extension) => '/index' + extension)]

// Parse source as data. Strings in examples, generated test templates and
// comments must not create dependency edges in the importing application.
export function importsOf(file, source) {
  const plugins = []
  if (/\.[cm]?tsx?$/.test(file)) plugins.push(['typescript', { dts: /\.d\.[cm]?ts$/.test(file) }])
  if (!/\.[cm]?ts$/.test(file)) plugins.push('jsx')
  const { program } = parse(source, {
    sourceType: 'unambiguous',
    plugins,
    attachComment: false,
    createImportExpressions: true,
  })
  const specifiers = new Set()
  const stack = [program]
  while (stack.length) {
    const node = stack.pop()
    const literal = moduleSource(node)
    if (literal?.type === 'StringLiteral') specifiers.add(literal.value)
    // Traverse child nodes only. Locations and parser metadata have no node type.
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) {
        for (const child of value) if (child?.type) stack.push(child)
      } else if (value?.type) stack.push(value)
    }
  }
  return [...specifiers].sort()
}

function moduleSource(node) {
  switch (node.type) {
    case 'ImportDeclaration':
    case 'ExportAllDeclaration':
    case 'ExportNamedDeclaration':
    case 'ImportExpression':
      return node.source
    case 'TSExternalModuleReference':
      return node.expression
    case 'CallExpression':
      if (node.callee.type === 'Identifier' && node.callee.name === 'require')
        return node.arguments[0]
  }
}

// Relative POSIX paths are the on-disk JSON format on every platform. Look up
// candidates in the directory index instead of calling stat for every suffix.
function resolveLocal(files, from, specifier) {
  const path = posix.join(posix.dirname(from), specifier)
  for (const suffix of suffixes) {
    const candidate = posix.normalize(path + suffix)
    if (files.has(candidate)) return candidate
  }
}

// Each edge represents one relationship between two files, even if several
// import expressions resolve to the same target (for example a ?raw import).
export function createImportMap(files) {
  const sources = [...files].filter((file) => /\.[cm]?[jt]sx?$/.test(file)).sort()
  const nodes = new Set(sources)
  const edges = []
  const external = new Set()
  const unresolved = []
  function addSource(from, source) {
    let imports
    try {
      imports = importsOf(from, source)
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error
      // Do not include parser messages or source excerpts from user repositories.
      unresolved.push({ from, reason: 'parse error', line: error.loc?.line })
      return
    }
    const targets = new Set()
    for (const specifier of imports) {
      if (!specifier.startsWith('.')) {
        external.add(specifier.split('?')[0])
        continue
      }
      const target = resolveLocal(files, from, specifier.split(/[?#]/)[0])
      if (target) targets.add(target)
      else unresolved.push({ from, specifier: specifier.split(/[?#]/)[0] })
    }
    for (const to of targets) {
      nodes.add(to)
      edges.push({ from, to })
    }
  }
  function result() {
    return {
      kind: 'static-import-map',
      nodes: [...nodes].sort(),
      edges,
      external: [...external].sort(),
      unresolved,
    }
  }
  return { sources, addSource, result }
}
