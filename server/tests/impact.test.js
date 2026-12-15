import { expect, it } from 'vitest'
import { buildGraph, impactOf, pullImpact } from '../../shared/impact.js'

it('combines renamed and changed files without double counting shared importers or cycles', () => {
  const graph = buildGraph({
    nodes: ['old', 'other', 'shared', 'app'],
    edges: [
      { from: 'shared', to: 'old' },
      { from: 'shared', to: 'other' },
      { from: 'app', to: 'shared' },
      { from: 'old', to: 'app' },
    ],
  })
  expect(
    pullImpact(graph, [
      { path: 'new', previousPath: 'old' },
      { path: 'other' },
      { path: 'missing' },
    ]),
  ).toEqual({
    matched: ['old', 'other'],
    unmatched: ['missing'],
    affected: ['shared', 'app'],
  })
})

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

it('separates a self-cycle from affected files and rejects stale selections', () => {
  const graph = buildGraph({ nodes: ['index.js'], edges: [{ from: 'index.js', to: 'index.js' }] })
  expect(impactOf(graph, 'index.js')).toMatchObject({
    direct: [],
    indirect: [],
    cycle: ['index.js'],
  })
  expect(() => impactOf(graph, 'old.js')).toThrow('current import map')
})
