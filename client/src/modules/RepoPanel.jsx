import React, { useEffect, useRef, useState } from 'react'
import { api } from '../api.js'
import { sampleFiles } from '../../../shared/samples.js'
export function RepoPanel({ metadata, revision, onLoad, onTransfer }) {
  const [repoUrl, setRepoUrl] = useState('')
  const [selected, setSelected] = useState([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const running = useRef(null)
  useEffect(() => {
    setSelected([])
  }, [metadata])
  useEffect(() => {
    setBusy(false)
    return () => {
      running.current?.abort()
    }
  }, [revision])
  let repository
  try {
    repository = JSON.parse(metadata)
  } catch {
    repository = null
  }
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
      if (context.length > 30000) throw new Error('Repository metadata exceeds the input limit.')
      setSelected([])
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
          onChange={(event) => setRepoUrl(event.target.value)}
          placeholder="https://github.com/owner/repo"
        />
      </label>
      <button type="button" disabled={busy || !repoUrl} onClick={load}>
        {busy ? 'Working…' : 'Fetch repository'}
      </button>
      {repository?.tree && (
        <>
          <p>
            {repository.name} · {repository.language || 'Mixed languages'} · {repository.stars}{' '}
            stars {repository.mocked ? '· Sample repository' : ''}
          </p>
          {repository.truncated && <p>Tree is truncated. Only listed files are available.</p>}
          <div className="file-list">
            {repository.tree
              .filter((file) => file.type === 'blob')
              .map((file) => (
                <label key={file.path}>
                  <input
                    type="checkbox"
                    checked={selected.includes(file.path)}
                    disabled={busy || (!selected.includes(file.path) && selected.length >= 5)}
                    onChange={(event) =>
                      setSelected((current) =>
                        event.target.checked
                          ? [...current, file.path]
                          : current.filter((path) => path !== file.path),
                      )
                    }
                  />
                  {file.path}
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
