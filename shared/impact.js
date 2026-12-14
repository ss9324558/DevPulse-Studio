export function buildGraph(data) {
  if (
    !Array.isArray(data?.nodes) ||
    !Array.isArray(data.edges) ||
    !data.nodes.length ||
    data.nodes.length > 10000 ||
    data.edges.length > 50000
  )
    throw new Error('Use a graph with 1–10,000 files and up to 50,000 imports.')
  const imports = new Map()
  const importers = new Map()
  for (const file of data.nodes) {
    if (typeof file !== 'string' || !file.trim() || imports.has(file))
      throw new Error('File names must be unique, nonempty strings.')
    imports.set(file, new Set())
    importers.set(file, new Set())
  }
  for (const edge of data.edges) {
    if (!imports.has(edge?.from) || !imports.has(edge?.to))
      throw new Error('An import references a missing file.')
    imports.get(edge.from).add(edge.to)
    importers.get(edge.to).add(edge.from)
  }
  return {
    imports,
    importers,
    unresolved: Array.isArray(data.unresolved) ? data.unresolved.length : 0,
  }
}

function distances(adjacency, files) {
  const queue = [...files]
  const distance = new Map(queue.map((file) => [file, 0]))
  for (let i = 0; i < queue.length; i++) {
    const current = queue[i]
    for (const next of adjacency.get(current)) {
      if (distance.has(next)) continue
      distance.set(next, distance.get(current) + 1)
      queue.push(next)
    }
  }
  for (const file of files) distance.delete(file)
  return distance
}

export function pullImpact(graph, changes) {
  const matched = new Set()
  const unmatched = []
  for (const change of changes) {
    const paths = [change.path, change.previousPath].filter((path) => graph.imports.has(path))
    if (!paths.length) unmatched.push(change.path)
    for (const path of paths) matched.add(path)
  }
  const affected = distances(graph.importers, matched)
  return { matched: [...matched], unmatched, affected: [...affected.keys()] }
}

export function impactOf(graph, file) {
  const upstream = distances(graph.importers, [file])
  const dependencies = distances(graph.imports, [file])
  const direct = []
  const indirect = []
  const cycle = []
  for (const [name, distance] of upstream) {
    if (distance === 1) direct.push(name)
    else indirect.push(name)
    if (dependencies.has(name)) cycle.push(name)
  }
  if (graph.imports.get(file).has(file)) cycle.push(file)
  return { direct, indirect, cycle, imports: [...graph.imports.get(file)] }
}
