import React, { useState } from 'react'
import { buildGraph, impactOf } from '../../../shared/impact.js'
import { modules } from '../../../shared/samples.js'
import { PullRequest } from './PullRequest.jsx'

const sample = buildGraph({
  nodes: ['api.js', 'orders.js', 'profile.js', 'dashboard.jsx', 'main.jsx'],
  edges: [
    { from: 'orders.js', to: 'api.js' },
    { from: 'profile.js', to: 'api.js' },
    { from: 'dashboard.jsx', to: 'orders.js' },
    { from: 'dashboard.jsx', to: 'profile.js' },
    { from: 'main.jsx', to: 'dashboard.jsx' },
  ],
})

export function ChangeImpact() {
  const [graph, setGraph] = useState(null)
  const [file, setFile] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  function load(nextGraph) {
    setGraph(nextGraph)
    setFile(nextGraph.imports.keys().next().value)
    setError('')
  }
  async function readGraph(event) {
    const selected = event.target.files[0]
    if (!selected) return
    event.target.value = ''
    setLoading(true)
    try {
      if (selected.size > 5 * 1024 * 1024) throw new Error('Choose a graph up to 5 MiB.')
      load(buildGraph(JSON.parse(await selected.text())))
    } catch (cause) {
      setGraph(null)
      setError(cause instanceof SyntaxError ? 'Choose a valid codegraph JSON file.' : cause.message)
    } finally {
      setLoading(false)
    }
  }
  const impact = graph && impactOf(graph, file)
  return (
    <section className="impact-panel">
      <div className="intro">
        <p>{modules['change-impact'].description}</p>
        <button disabled={loading} onClick={() => load(sample)}>
          Load sample data
        </button>
      </div>
      <PullRequest graph={graph} sampleGraph={graph === sample} onSelect={setFile} />
      <div className="panel">
        <label>
          Local import map
          <input type="file" accept=".json" onChange={readGraph} disabled={loading} />
        </label>
        <p>
          From DevPulse, run <code>npm run codegraph -- /path/to/project</code> and open{' '}
          <code>.cache/codegraph.json</code>. The map covers relative JavaScript and TypeScript
          imports and stays in your browser.
        </p>
        {error && (
          <p className="error-message" role="alert">
            {error}
          </p>
        )}
        {impact && (
          <>
            <label>
              Changed file
              <select value={file} onChange={(event) => setFile(event.target.value)}>
                {[...graph.imports.keys()].map((name) => (
                  <option key={name}>{name}</option>
                ))}
              </select>
            </label>
            <p role="status">
              Potentially affected files · {impact.direct.length + impact.indirect.length} of{' '}
              {graph.imports.size}
            </p>
            {graph.unresolved > 0 && (
              <p className="notice">
                {graph.unresolved} unresolved imports may affect these results.
              </p>
            )}
            <div className="workspace-grid">
              {[
                ['Direct importers', impact.direct],
                ['Indirect importers', impact.indirect],
                ['Imports from this file', impact.imports],
                ['Files in a cycle with this file', impact.cycle],
              ].map(([title, names]) => (
                <section key={title} className="finding">
                  <h3>
                    {title} ({names.length})
                  </h3>
                  <div className="file-list">
                    {names.map((name) => (
                      <button key={name} onClick={() => setFile(name)}>
                        {name}
                      </button>
                    ))}
                  </div>
                </section>
              ))}
            </div>
          </>
        )}
      </div>
    </section>
  )
}
