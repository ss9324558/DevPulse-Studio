import { parse } from '@babel/parser'

// The import scanner and field analysis must accept the same JS/TS syntax.
// Keep the parser out of contracts.js, which ships in standalone Node tests.
export function parseSource(file, source) {
  const plugins = []
  if (/\.[cm]?tsx?$/.test(file)) plugins.push(['typescript', { dts: /\.d\.[cm]?ts$/.test(file) }])
  if (!/\.[cm]?ts$/.test(file)) plugins.push('jsx')
  const { program } = parse(source, {
    sourceType: 'unambiguous',
    plugins,
    attachComment: false,
    createImportExpressions: true,
  })
  return program
}
