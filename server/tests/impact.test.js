import { expect, it } from 'vitest'
import { buildGraph, impactOf } from '../../shared/impact.js'

it('finds direct and transitive importers once, even across diamonds and cycles', () => {
  const graph = buildGraph({
    nodes: ['api', 'orders', 'users', 'app', 'main', 'unrelated'],
    edges: [
      ['orders', 'api'],
      ['users', 'api'],
      ['app', 'orders'],
      ['app', 'users'],
      ['main', 'app'],
      ['api', 'orders'],
      ['users', 'api'],
    ].map(([from, to]) => ({ from, to })),
  })
  expect(impactOf(graph, 'api')).toEqual({
    imports: ['orders'],
    direct: ['orders', 'users'],
    indirect: ['app', 'main'],
    cycle: ['orders'],
  })
  expect(impactOf(graph, 'unrelated').direct).toEqual([])
})
it('handles deep dependency chains iteratively and rejects unknown nodes', () => {
  const nodes = Array.from({ length: 10000 }, (_, i) => 'module' + i)
  const edges = nodes.slice(1).map((from, i) => ({ from, to: nodes[i] }))
  expect(impactOf(buildGraph({ nodes, edges }), nodes[0]).indirect).toHaveLength(9998)
  expect(() =>
    buildGraph({ nodes: ['index.js'], edges: [{ from: 'index.js', to: 'absent' }] }),
  ).toThrow('missing file')
})
