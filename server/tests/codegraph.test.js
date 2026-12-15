import { expect, it } from 'vitest'
import { createImportMap, importsOf } from '../../scripts/import-map.mjs'

it('extracts literal dependencies from JS, TS and JSX while ignoring examples and computed calls', () => {
  const source = [
    "// import './comment'",
    'const example = "import \'./in-a-string\'"',
    "import type { User } from './model'",
    "export { load } from './load'",
    'const component = <Panel />',
    "const lib = require('./lib')",
    "const lazy = () => import('./lazy')",
    'const computed = name => import(name)',
  ].join('\n')
  expect(importsOf('app.tsx', source)).toEqual(['./lazy', './lib', './load', './model'])
})
it('indexes assets and directory imports, deduplicates targets and flags missing files', () => {
  const graph = createImportMap(
    new Set(['src/app.js', 'src/util/index.ts', 'logo.svg', 'other.svg']),
  )
  graph.addSource(
    'src/app.js',
    `
 import './util'
 export * from './util/index.ts'
 import '../logo.svg?raw'
 import 'react'
 import './missing'
 `,
  )
  expect(graph.result()).toEqual({
    kind: 'static-import-map',
    nodes: ['logo.svg', 'src/app.js', 'src/util/index.ts'],
    edges: [
      { from: 'src/app.js', to: 'logo.svg' },
      { from: 'src/app.js', to: 'src/util/index.ts' },
    ],
    external: ['react'],
    unresolved: [{ from: 'src/app.js', specifier: './missing' }],
  })
})
it('retains partial results and reports syntax errors without source text', () => {
  const graph = createImportMap(new Set(['bad.ts', 'ok.js']))
  graph.addSource('bad.ts', 'export const invalid = ;')
  graph.addSource('ok.js', "import './bad'")
  expect(graph.result().unresolved).toEqual([{ from: 'bad.ts', reason: 'parse error', line: 1 }])
  expect(graph.result().edges).toEqual([{ from: 'ok.js', to: 'bad.ts' }])
})
