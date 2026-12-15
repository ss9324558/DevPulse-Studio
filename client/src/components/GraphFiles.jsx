import React, { useEffect, useMemo, useState } from 'react'

const PAGE_SIZE = 50

// Bound DOM work independently of graph size. The selector keeps the current
// file available even when another page or a search hides it.
export function FilePage({ items, title, children }) {
  const [page, setPage] = useState(0)
  useEffect(() => setPage(0), [items])
  const start = page * PAGE_SIZE
  const end = Math.min(start + PAGE_SIZE, items.length)
  return (
    <>
      {items.length > PAGE_SIZE && (
        <div className="actions">
          <button
            disabled={!page}
            aria-label={'Previous page of ' + title}
            onClick={() => setPage(page - 1)}
          >
            Previous
          </button>
          <small role="status">
            {start + 1}–{end} of {items.length}
          </small>
          <button
            disabled={end >= items.length}
            aria-label={'Next page of ' + title}
            onClick={() => setPage(page + 1)}
          >
            Next
          </button>
        </div>
      )}
      <React.Fragment key={page}>{children(items.slice(start, end))}</React.Fragment>
    </>
  )
}

export function FileGroup({ title, names, select }) {
  return (
    <section className="finding">
      <h3>
        {title} ({names.length})
      </h3>
      <FilePage items={names} title={title}>
        {(visible) => (
          <div className="file-list">
            {visible.map((name) => (
              <button key={name} onClick={() => select(name)}>
                {name}
              </button>
            ))}
          </div>
        )}
      </FilePage>
    </section>
  )
}

export function FilePicker({ graph, file, onSelect }) {
  const [search, setSearch] = useState('')
  // Normalize names once per imported graph and the query once per edit.
  const index = useMemo(
    () => Array.from(graph.imports.keys(), (name) => ({ name, lower: name.toLowerCase() })),
    [graph],
  )
  const query = search.trim().toLowerCase()
  const matches = useMemo(
    () => index.filter((item) => item.lower.includes(query)).map((item) => item.name),
    [index, query],
  )
  useEffect(() => setSearch(''), [graph])
  return (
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
        <div>
          <FilePage items={matches} title="files">
            {(visible) => (
              <label>
                Changed file
                <select value={file} onChange={(e) => onSelect(e.target.value)}>
                  {!visible.includes(file) && <option value={file}>{file}</option>}
                  {visible.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </FilePage>
        </div>
      </div>
      {query && (
        <small role="status">
          {matches.length} matching {matches.length === 1 ? 'file' : 'files'}. Current selection
          stays available.
        </small>
      )}
    </>
  )
}
