import { readdir, readFile, mkdir, writeFile, access } from 'node:fs/promises'
import { resolve, relative, dirname } from 'node:path'
const root = process.cwd()
const files = []
async function walk(directory) {
  for (const entry of await readdir(resolve(root, directory), { withFileTypes: true })) {
    const path = `${directory}/${entry.name}`
    if (entry.isDirectory()) await walk(path)
    else if (entry.isFile() && /\.[cm]?jsx?$/.test(path)) files.push(path)
  }
}
for (const directory of ['client/src', 'server/src', 'shared']) await walk(directory)
files.sort()
const edges = [],
  external = new Set(),
  unresolved = []
for (const file of files) {
  const source = await readFile(resolve(root, file), 'utf8')
  const imports = [
    ...source.matchAll(
      /(?:\bimport\s+(?:[^'";]*?\s+from\s+)?|\bexport\s+[^'";]*?\s+from\s+|\bimport\s*\()\s*['"]([^'"]+)['"]/g,
    ),
  ].map((match) => match[1])
  for (const specifier of imports) {
    if (!specifier.startsWith('.')) {
      external.add(specifier)
      continue
    }
    let target
    for (const suffix of ['', '.js', '.jsx', '/index.js']) {
      const candidate = resolve(dirname(resolve(root, file)), specifier + suffix)
      if (!candidate.startsWith(root + '/')) continue
      try {
        await access(candidate)
        target = relative(root, candidate)
        break
      } catch {
        /* Try next extension. */
      }
    }
    if (target) edges.push({ from: file, to: target })
    else unresolved.push({ from: file, specifier })
  }
}
const nodes = [...new Set([...files, ...edges.map((edge) => edge.to)])].sort()
const ids = new Map(nodes.map((file, index) => [file, `N${index}`]))
const mermaid =
  [
    'flowchart LR',
    ...nodes.map((file) => `${ids.get(file)}["${file}"]`),
    ...edges.map((edge) => `${ids.get(edge.from)} --> ${ids.get(edge.to)}`),
  ].join('\n') + '\n'
await mkdir('.cache', { recursive: true })
await writeFile(
  '.cache/codegraph.json',
  JSON.stringify(
    { kind: 'static-import-map', nodes, edges, external: [...external].sort(), unresolved },
    null,
    2,
  ) + '\n',
)
await writeFile('.cache/codegraph.mmd', mermaid)
console.log(
  `Static import map generated with ${nodes.length} nodes, ${edges.length} local imports and ${unresolved.length} unresolved imports`,
)
if (unresolved.length) process.exitCode = 1
