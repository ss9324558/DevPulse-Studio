import React, { useEffect, useRef, useState } from 'react'
import { bytes } from '../services/jsonInput.js'

const examples = [
  {
    name: 'Checkout.tsx',
    text: [
      'export function Checkout({ response }) {',
      '  const customer = response.user',
      '  const returning = customer.id === 101',
      '  return <h2>{returning && customer.name}</h2>',
      '}',
    ].join('\n'),
  },
  {
    name: 'Receipt.ts',
    text: [
      'export function receipt(response: OrderResponse) {',
      '  const { email } = response.user',
      '  return { recipient: email }',
      '}',
    ].join('\n'),
  },
]
const fileLimit = 256 * 1024
const batchLimit = 2 * 1024 * 1024

async function readSources(files, snippet) {
  const sources = [...files]
  if (snippet.trim())
    sources.push({ name: 'Snippet.tsx', size: bytes(snippet), text: async () => snippet })
  if (!sources.length) throw new Error('Choose source files or paste a snippet.')
  if (sources.length > 50) throw new Error('Choose up to 50 sources, including the snippet.')
  let total = 0
  for (const file of sources) {
    if (!/\.[cm]?[jt]sx?$/i.test(file.name))
      throw new Error('Choose JavaScript or TypeScript files, including JSX or TSX.')
    if (file.size > fileLimit) throw new Error('Each source must be at most 256 KiB.')
    total += file.size
  }
  if (total > batchLimit) throw new Error('Choose up to 2 MiB of source in total.')
  const names = new Set()
  const result = []
  for (const file of sources) {
    const name = file.webkitRelativePath || file.name
    if (names.has(name))
      throw new Error('Duplicate filename ' + name + '. Scan these files separately.')
    names.add(name)
    result.push({ name, text: await file.text() })
  }
  return result
}

export function FieldImpact({ changes, demo, impact, onResult }) {
  const [root, setRoot] = useState('response')
  const [snippet, setSnippet] = useState('')
  const [files, setFiles] = useState([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const request = useRef(0)
  const picker = useRef(null)
  useEffect(
    () => () => {
      request.current++
    },
    [],
  )
  function reset() {
    request.current++
    setBusy(false)
    onResult(null)
    setError('')
  }
  async function scan(sample) {
    reset()
    const id = request.current
    setBusy(true)
    try {
      const sources = sample ? examples : await readSources(files, snippet)
      // Load Babel only after an explicit scan. Source text stays in this tab.
      const { analyzeFields } = await import('../services/fieldImpact.js')
      if (id !== request.current) return
      const result = analyzeFields(changes, sources, sample ? 'response' : root.trim())
      onResult({ ...result, sample })
    } catch (cause) {
      if (id === request.current) setError(cause.message)
    } finally {
      if (id === request.current) setBusy(false)
    }
  }
  const ownInput = files.length || snippet.trim().length
  return (
    <section
      className={impact ? 'field-impact' : 'field-impact no-print'}
      aria-label="API field impact"
    >
      <div className="split no-print">
        <div>
          <h3>API field impact</h3>
          <p>Find possible reads of changed fields in frontend code.</p>
        </div>
        {demo && (
          <button disabled={busy} onClick={() => scan(true)}>
            Trace sample fields
          </button>
        )}
      </div>
      <details className="no-print" open={!demo || undefined}>
        <summary>Scan your code locally</summary>
        <div className="workspace-grid">
          <label>
            Response variable or path
            <input
              value={root}
              onChange={(event) => {
                reset()
                setRoot(event.target.value)
              }}
              placeholder="response or res.data"
            />
          </label>
          <label>
            JavaScript or TypeScript files
            <input
              type="file"
              multiple
              ref={picker}
              accept=".js,.ts,.jsx,.tsx,.mjs,.cjs,.mts,.cts"
              onChange={(event) => {
                reset()
                setFiles(Array.from(event.target.files))
              }}
            />
          </label>
        </div>
        <label>
          Or paste a snippet
          <textarea
            spellCheck="false"
            placeholder="const name = response.user.name"
            value={snippet}
            onChange={(event) => {
              reset()
              setSnippet(event.target.value)
            }}
          />
        </label>
        <small>
          Up to 50 sources · 256 KiB each · 2 MiB total. Each file should use the chosen variable
          for the response. Code stays in this tab and is never executed. Editing the comparison
          clears selected sources.
        </small>
        <div className="actions">
          <button disabled={busy || !ownInput} onClick={() => scan(false)}>
            Analyze field impact
          </button>
          <button
            disabled={!ownInput && !impact}
            onClick={() => {
              reset()
              setSnippet('')
              setFiles([])
              picker.current.value = ''
            }}
          >
            Clear sources
          </button>
        </div>
      </details>
      {busy && <p role="status">Scanning source files…</p>}
      {error && (
        <p role="alert" className="error-message">
          {error}
        </p>
      )}
      {impact && (
        <>
          <p role="status">
            {impact.scanned ? (
              <>
                <strong>
                  {impact.referenced} changed {impact.referenced === 1 ? 'path' : 'paths'}{' '}
                  referenced
                </strong>{' '}
                · {impact.reads} {impact.reads === 1 ? 'read' : 'reads'} in {impact.matchedFiles}{' '}
                {impact.matchedFiles === 1 ? 'file' : 'files'} · {impact.scanned} scanned{' '}
                {impact.sample ? '· Sample code' : ''}
              </>
            ) : (
              <strong>No files could be analyzed</strong>
            )}
          </p>
          {impact.skipped.length > 0 && (
            <div role="alert" className="review">
              {impact.scanned > 0 ? 'Partial scan. ' : ''}Could not parse{' '}
              {impact.skipped
                .map(({ file, line }) => file + (line ? ' at line ' + line : ''))
                .join(', ')}
              .
            </div>
          )}
          <small>
            Matched from <code>{impact.root}</code> across all listed changes. Locations use file,
            line and column. Dynamic keys and data passed between functions can be missed. Confirm
            each caller before changing it.
          </small>
          {impact.sample && (
            <details className="no-print">
              <summary>View sample source files</summary>
              {examples.map(({ name, text }) => (
                <div key={name}>
                  <strong>{name}</strong>
                  <pre>{text}</pre>
                </div>
              ))}
            </details>
          )}
        </>
      )}
    </section>
  )
}
