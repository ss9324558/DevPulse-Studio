import React, { useEffect, useMemo, useRef, useState } from 'react'
import { api } from '../api.js'
import { pullImpact } from '../../../shared/impact.js'

import { FileGroup, FilePage } from '../components/GraphFiles.jsx'

const example = {
  repository: 'Sample pull request',
  number: 12,
  files: [
    { path: 'api.js', status: 'modified' },
    { path: 'user-profile.js', previousPath: 'profile.js', status: 'renamed' },
    { path: 'README.md', status: 'modified' },
  ],
}

export function PullRequest({ graph, sampleGraph, onSelect }) {
  const [url, setUrl] = useState('')
  const [pull, setPull] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const running = useRef(null)
  useEffect(() => () => running.current?.abort(), [])
  const impact = useMemo(() => {
    if (!graph || !pull || sampleGraph !== (pull === example)) return null
    return pullImpact(graph, pull.files)
  }, [graph, pull, sampleGraph])

  function reset(value, next = null) {
    running.current?.abort()
    setUrl(value)
    setPull(next)
    setBusy(false)
    setError('')
  }

  async function load(page) {
    running.current?.abort()
    const controller = new AbortController()
    running.current = controller
    setBusy(true)
    setError('')
    if (page === 1) setPull(null)
    try {
      const query = new URLSearchParams({ pullUrl: url.trim(), page })
      const result = await api('/api/github/pull-files?' + query, { signal: controller.signal })
      if (controller.signal.aborted) return
      if (page === 1) setPull(result)
      else {
        const files = new Map([...pull.files, ...result.files].map((file) => [file.path, file]))
        setPull({ ...result, files: [...files.values()] })
      }
    } catch (cause) {
      if (!controller.signal.aborted) setError(cause.message)
    } finally {
      if (!controller.signal.aborted) setBusy(false)
    }
  }

  return (
    <section className="repo-panel">
      <form
        onSubmit={(event) => {
          event.preventDefault()
          load(1)
        }}
      >
        <label>
          Public GitHub pull request
          <input
            value={url}
            onChange={(event) => reset(event.target.value)}
            placeholder="https://github.com/owner/repo/pull/123"
          />
        </label>
        <div className="actions">
          <button type="submit" disabled={!url.trim() || busy}>
            {busy ? 'Loading files…' : 'Fetch changed files'}
          </button>
          {sampleGraph && (
            <button type="button" onClick={() => reset('', example)}>
              Load sample changes
            </button>
          )}
        </div>
      </form>
      {error && (
        <p role="alert" className="error-message">
          {error}
        </p>
      )}
      {pull && (pull !== example || sampleGraph) && (
        <>
          <h3>
            {pull.repository} #{pull.number}
          </h3>
          <p role="status">{pull.files.length} changed files loaded</p>
          {pull.nextPage && (
            <div className="notice">
              Partial results.{' '}
              <button disabled={busy} onClick={() => load(pull.nextPage)}>
                Load more files
              </button>
            </div>
          )}
          {pull.limitReached && (
            <p className="notice">
              GitHub’s 3,000-file limit was reached. Additional files may be missing.
            </p>
          )}
          <details>
            <summary>Changed paths</summary>
            <FilePage items={pull.files} title="changed paths">
              {(visible) => (
                <ul className="file-list">
                  {visible.map((file) => (
                    <li key={file.path}>
                      {file.status} · {file.previousPath && file.previousPath + ' → '}
                      {file.path}
                    </li>
                  ))}
                </ul>
              )}
            </FilePage>
          </details>
          {!impact && <p>Open an import map for this repository below to see affected files.</p>}
          {impact && (
            <>
              <p>
                Matched {impact.matched.length} paths in the local map. Check that it represents the
                same repository and revision.
              </p>
              {impact.unmatched.length > 0 && (
                <details>
                  <summary>Outside the map ({impact.unmatched.length})</summary>
                  <FilePage items={impact.unmatched} title="unmatched paths">
                    {(visible) => (
                      <ul className="file-list">
                        {visible.map((name) => (
                          <li key={name}>{name}</li>
                        ))}
                      </ul>
                    )}
                  </FilePage>
                </details>
              )}
              <div className="workspace-grid">
                {[
                  ['Changed files in map', impact.matched],
                  ['Other affected files', impact.affected],
                ].map(([title, names]) => (
                  <FileGroup title={title} key={title} names={names} select={onSelect} />
                ))}
              </div>
            </>
          )}
        </>
      )}
    </section>
  )
}
