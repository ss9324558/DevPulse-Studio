import React, { useMemo, useRef, useState } from 'react'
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

function FileGroup({ title, names, select }) {
  const [page, setPage] = useState(0)
  React.useEffect(() => setPage(0), [names])
  const start = page * 50
  return (
    <section className="finding">
      <h3>
        {title} ({names.length})
      </h3>
      {names.length > 50 && (
        <div className="actions">
          <button
            disabled={!page}
            aria-label={'Previous page of ' + title}
            onClick={() => setPage(page - 1)}
          >
            Previous
          </button>
          <small role="status">
            {start + 1}–{Math.min(start + 50, names.length)} of {names.length}
          </small>
          <button
            disabled={start + 50 >= names.length}
            aria-label={'Next page of ' + title}
            onClick={() => setPage(page + 1)}
          >
            Next
          </button>
        </div>
      )}
      <div className="file-list" key={page}>
        {names.slice(start, start + 50).map((name) => (
          <button key={name} onClick={() => select(name)}>
            {name}
          </button>
        ))}
      </div>
    </section>
  )
}

function ImpactMap({ file, impact, select }) {
  const [zoom, setZoom] = useState(100)
  const viewport = useRef(null)
  const direct = impact.direct.slice(0, 49)
  const indirect = impact.indirect.slice(0, 49 - direct.length)
  const cycles = new Set(impact.cycle)
  return (
    <section className="no-print">
      <div className="split">
        <h3>Importer map</h3>
        <div className="actions">
          <button aria-label="Zoom out" disabled={zoom <= 75} onClick={() => setZoom(zoom - 25)}>
            −
          </button>
          <span>{zoom}%</span>
          <button aria-label="Zoom in" disabled={zoom >= 175} onClick={() => setZoom(zoom + 25)}>
            +
          </button>
          <button
            onClick={() => {
              setZoom(100)
              viewport.current.scrollLeft = 0
              viewport.current.scrollTop = 0
            }}
          >
            Reset view
          </button>
        </div>
      </div>
      <div
        ref={viewport}
        className="graph-viewport"
        tabIndex={0}
        role="region"
        aria-label="Scrollable map of importer groups"
      >
        <div className="graph" style={{ fontSize: zoom + '%' }}>
          {[[file], direct, indirect].map((names, index) => (
            <div key={index} className="group">
              <strong>{['Selected', 'Direct', 'Indirect'][index]}</strong>
              {names.length === 0 && (
                <small>{index === 2 && impact.indirect.length ? 'See list below' : 'None'}</small>
              )}
              {names.map((name) => (
                <button
                  key={name}
                  className={index === 0 ? 'primary-button' : ''}
                  aria-label={'Explore ' + name}
                  onClick={() => select(name)}
                >
                  {name}
                  {cycles.has(name) && ' · Cycle'}
                </button>
              ))}
            </div>
          ))}
        </div>
      </div>
      <small>
        Grouped by distance from the selected file. Scroll to pan.{' '}
        {impact.direct.length + impact.indirect.length > 49 &&
          'Preview limited to 50 files. Full lists below.'}
      </small>
    </section>
  )
}

export function ChangeImpact() {
  const [graph, setGraph] = useState(null)
  const [search, setSearch] = useState('')
  const [file, setFile] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  function load(nextGraph) {
    setGraph(nextGraph)
    setSearch('')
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
  const impact = useMemo(() => graph && impactOf(graph, file), [graph, file])
  const matches = useMemo(
    () =>
      graph
        ? [...graph.imports.keys()].filter((name) =>
            name.toLowerCase().includes(search.trim().toLowerCase()),
          )
        : [],
    [graph, search],
  )
  function select(name) {
    setSearch('')
    setFile(name)
  }
  return (
    <section className="impact-panel">
      {loading && <p role="status">Reading local import map…</p>}
      <div className="intro">
        <p>{modules['change-impact'].description}</p>
        <button disabled={loading} onClick={() => load(sample)}>
          Load sample data
        </button>
      </div>
      <PullRequest graph={graph} sampleGraph={graph === sample} onSelect={select} />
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
            <div className="workspace-grid">
              <label>
                Search files
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Filter by file name or path…"
                />
              </label>
              <label>
                Changed file
                <select value={file} onChange={(event) => setFile(event.target.value)}>
                  {!matches.includes(file) && <option value={file}>{file}</option>}
                  {matches.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            {search && (
              <small role="status">
                {matches.length} matching {matches.length === 1 ? 'file' : 'files'}. Current
                selection stays available.
              </small>
            )}
            <p role="status">
              Potentially affected files · {impact.direct.length + impact.indirect.length} of{' '}
              {graph.imports.size}
            </p>
            {graph.unresolved > 0 && (
              <p className="notice">
                {graph.unresolved} unresolved imports may affect these results.
              </p>
            )}
            <ImpactMap key={file} file={file} impact={impact} select={select} />
            <div className="workspace-grid">
              {[
                ['Direct importers', impact.direct],
                ['Indirect importers', impact.indirect],
                ['Imports from this file', impact.imports],
                ['Files in a cycle with this file', impact.cycle],
              ].map(([title, names]) => (
                <FileGroup key={file + title} names={names} title={title} select={select} />
              ))}
            </div>
          </>
        )}
      </div>
    </section>
  )
}
