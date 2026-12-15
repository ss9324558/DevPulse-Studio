import { ANALYSIS_CHARACTERS } from '../../../shared/limits.js'
import React, { useEffect, useRef, useState } from 'react'
import { api } from '../api.js'
import { sampleFiles } from '../../../shared/samples.js'
import { isRepositoryPath } from '../../../shared/repository.js'

function parseRepositoryContext(metadata) {
  let repo
  try {
    repo = JSON.parse(metadata)
  } catch {
    return null
  }
  if (!Array.isArray(repo?.tree)) return null
  const paths = new Set()
  for (const item of repo.tree) {
    if (item?.type === 'blob' && isRepositoryPath(item.path)) paths.add(item.path)
  }
  return {
    name: typeof repo.name === 'string' ? repo.name : 'Repository',
    language: typeof repo.language === 'string' ? repo.language : 'Mixed languages',
    stars: Number.isFinite(repo.stars) ? repo.stars : 'Unknown',
    mocked: repo.mocked === true,
    truncated: repo.truncated === true,
    repoUrl: typeof repo.repoUrl === 'string' ? repo.repoUrl : '',
    paths: [...paths],
  }
}

export function RepoPanel({ metadata, revision, onLoad, onTransfer }) {
  const [repoUrl, setRepoUrl] = useState('')
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const running = useRef(null)
  useEffect(() => {
    setSelected([])
    setQuery('')
  }, [metadata])
  useEffect(() => {
    setBusy(false)
    return () => {
      running.current?.abort()
    }
  }, [revision])
  const repository = React.useMemo(() => parseRepositoryContext(metadata), [metadata])
  const normalizedQuery = query.trim().toLowerCase()
  const paths = repository?.paths.filter((path) => path.toLowerCase().includes(normalizedQuery))
  async function load() {
    running.current?.abort()
    const controller = new AbortController()
    running.current = controller
    setBusy(true)
    setError('')
    try {
      const repo = await api(`/api/github/tree?repoUrl=${encodeURIComponent(repoUrl)}`, {
        signal: controller.signal,
      })
      if (controller.signal.aborted) return
      const context = JSON.stringify({ ...repo, repoUrl })
      if (context.length > ANALYSIS_CHARACTERS)
        throw new Error('Repository metadata exceeds the input limit.')
      onLoad(repo.description || repo.name, context)
    } catch (cause) {
      if (!controller.signal.aborted) setError(cause.message)
    } finally {
      if (!controller.signal.aborted) setBusy(false)
    }
  }
  async function audit() {
    running.current?.abort()
    const controller = new AbortController()
    running.current = controller
    setBusy(true)
    setError('')
    try {
      const parts = await Promise.all(
        selected.map(async (path) => {
          const file = repository.mocked
            ? { content: sampleFiles[path] }
            : await api(
                `/api/github/file?repoUrl=${encodeURIComponent(repository.repoUrl)}&path=${encodeURIComponent(path)}`,
                { signal: controller.signal },
              )
          if (typeof file.content !== 'string') throw new Error('File content is unavailable.')
          return `// ${path}\n${file.content}`
        }),
      )
      if (!controller.signal.aborted) onTransfer(parts.join('\n\n'))
    } catch (cause) {
      if (!controller.signal.aborted) setError(cause.message)
    } finally {
      if (!controller.signal.aborted) setBusy(false)
    }
  }
  return (
    <section className="repo-panel no-print">
      <label>
        Public GitHub URL
        <input
          value={repoUrl}
          onChange={(event) => {
            // Do not populate the editor from a URL the user has already changed.
            running.current?.abort()
            setBusy(false)
            setError('')
            setRepoUrl(event.target.value)
          }}
          placeholder="https://github.com/owner/repo"
        />
      </label>
      <button type="button" disabled={busy || !repoUrl} onClick={load}>
        {busy ? 'Working…' : 'Fetch repository'}
      </button>
      {repository && (
        <>
          <p>
            {repository.name} · {repository.language || 'Mixed languages'} · {repository.stars}{' '}
            stars {repository.mocked ? '· Sample repository' : ''}
          </p>
          {repository.truncated && <p>Tree is truncated. Only listed files are available.</p>}
          <label>
            Search repository files
            <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} />
          </label>
          <p role="status">
            {paths.length} paths · {selected.length} of 5 selected
          </p>
          <div className="file-list">
            {paths.map((path) => (
              <label key={path}>
                <input
                  type="checkbox"
                  checked={selected.includes(path)}
                  disabled={busy || (!selected.includes(path) && selected.length >= 5)}
                  onChange={(event) =>
                    setSelected((current) =>
                      event.target.checked
                        ? [...current, path]
                        : current.filter((selectedPath) => selectedPath !== path),
                    )
                  }
                />
                {path}
              </label>
            ))}
          </div>
          <button type="button" disabled={!selected.length || busy} onClick={audit}>
            Audit selected files
          </button>
        </>
      )}
      {error && (
        <p className="error-message" role="alert">
          {error}
        </p>
      )}
    </section>
  )
}
