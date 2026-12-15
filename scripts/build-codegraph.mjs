import { readdir, readFile, mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { createImportMap } from './import-map.mjs'
const root = resolve(process.argv[2] || '.')
const skip = new Set(['node_modules', 'dist', 'build', 'coverage', 'vendor'])
// Index assets too, but only read the source files selected by the scanner.
const files = new Set()
async function walk(directory) {
  for (const entry of await readdir(resolve(root, directory), { withFileTypes: true })) {
    if (entry.name.startsWith('.') || skip.has(entry.name)) continue
    const path = directory ? `${directory}/${entry.name}` : entry.name
    if (entry.isDirectory()) await walk(path)
    else if (entry.isFile()) files.add(path)
  }
}
const directories = process.argv[2] ? [''] : ['client/src', 'server/src', 'shared']
for (const directory of directories) await walk(directory)
const scanner = createImportMap(files)
for (const file of scanner.sources)
  scanner.addSource(file, await readFile(resolve(root, file), 'utf8'))
const graph = scanner.result()
const { nodes, edges, unresolved } = graph
const ids = new Map(nodes.map((file, index) => [file, `N${index}`]))
const mermaid =
  [
    'flowchart LR',
    ...nodes.map((file) => `${ids.get(file)}["${file.replace(/["<>\r\n]/g, '_')}"]`),
    ...edges.map((edge) => `${ids.get(edge.from)} --> ${ids.get(edge.to)}`),
  ].join('\n') + '\n'
await mkdir('.cache', { recursive: true })
await writeFile('.cache/codegraph.json', JSON.stringify(graph, null, 2) + '\n')
await writeFile('.cache/codegraph.mmd', mermaid)
console.log(
  `Static import map generated with ${nodes.length} nodes, ${edges.length} local imports and ${unresolved.length} unresolved imports`,
)
if (unresolved.length) process.exitCode = 1
