import React, { useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { bytes as utf8Bytes, formatJson, jsonTokens } from '../services/jsonInput.js'
import { LOCAL_JSON_BYTES } from '../../../shared/limits.js'
import { Icon, CopyButton } from './Controls.jsx'

// The text area remains usable without highlighting. Bound the number of
// rendered spans so a large paste cannot create a DOM node per JSON token.
function tokenKind(value, following) {
  if (value.startsWith('"')) return /^\s*:/.test(following) ? 'key' : 'string'
  if (/^[\d-]/.test(value)) return 'number'
  if (/^(true|false|null)$/.test(value)) return 'literal'
  return ''
}

function highlight(text) {
  if (!text || text.length > 32768) return null
  const parts = []
  let end = 0
  for (const match of text.matchAll(jsonTokens)) {
    const value = match[0],
      index = match.index
    if (parts.length > 6000) return null
    parts.push(text.slice(end, index))
    end = index + value.length
    const kind = tokenKind(value, text.slice(end))
    parts.push(
      <span key={index} className={kind}>
        {value}
      </span>,
    )
  }
  parts.push(text.slice(end), '\n')
  return parts
}
export function JsonEditor({
  label,
  value,
  onChange,
  placeholder,
  error,
  onError,
  setReading,
  onCompare,
}) {
  const id = useId(),
    input = useRef(null),
    overlay = useRef(null),
    file = useRef(null)
  const [busy, setBusy] = useState(false)
  const [first, setFirst] = useState(1)
  const bytes = useMemo(() => utf8Bytes(value), [value])
  const lines = useMemo(() => {
    let n = 1
    for (let i = 0; i < value.length; i++) if (value[i] === '\n') n++
    return n
  }, [value])
  const highlighted = useMemo(() => highlight(value), [value])
  function sync() {
    const { scrollTop, scrollLeft } = input.current
    const line = Math.floor(scrollTop / 22)
    setFirst(line + 1)
    if (overlay.current)
      overlay.current.style.transform = 'translate(' + -scrollLeft + 'px,' + -scrollTop + 'px)'
    input.current.parentNode.style.setProperty('--offset', -(scrollTop % 22) + 'px')
  }
  useLayoutEffect(sync, [value])
  async function read(event) {
    const selected = event.target.files[0]
    if (!selected) return
    event.target.value = ''
    if (selected.size > LOCAL_JSON_BYTES) return onError(label + ' exceeds 1 MiB.')
    if (value && !window.confirm('Replace the ' + label.toLowerCase() + ' with this file?')) return
    setBusy(true)
    setReading(true)
    try {
      onChange((await selected.text()).replace(/\r\n?/g, '\n'))
    } catch {
      onError(label + ' file could not be read.')
    } finally {
      setBusy(false)
      setReading(false)
    }
  }
  return (
    <div className="json-editor">
      <div className="editor-bar">
        <label htmlFor={id}>{label}</label>
        <div className="actions">
          <button
            type="button"
            disabled={!value || busy}
            aria-label={'Format ' + label.toLowerCase()}
            onClick={() => {
              try {
                onChange(formatJson(value, label))
              } catch (e) {
                onError(e.message)
              }
            }}
          >
            Format
          </button>
          <input
            hidden
            type="file"
            ref={file}
            accept=".json,application/json"
            aria-label={label + ' file'}
            onChange={read}
          />
          <button
            type="button"
            title="Import JSON"
            disabled={busy}
            aria-label={'Import ' + label.toLowerCase()}
            onClick={() => file.current.click()}
          >
            <Icon name="import" />
          </button>
          <CopyButton label={'Copy ' + label.toLowerCase()} text={value} />
        </div>
      </div>
      <div className={'code-input' + (highlighted ? ' highlighted' : '')}>
        <div className="gutter" aria-hidden="true">
          <div>
            {Array.from(
              { length: Math.min(70, Math.max(0, lines - first + 1)) },
              (_, i) => first + i,
            ).join('\n')}
          </div>
        </div>
        {highlighted && (
          <pre aria-hidden="true" ref={overlay}>
            {highlighted}
          </pre>
        )}
        <textarea
          id={id}
          wrap="off"
          ref={input}
          readOnly={busy}
          required
          spellCheck="false"
          aria-invalid={!!error || bytes > LOCAL_JSON_BYTES}
          aria-describedby={id + '-status'}
          onScroll={sync}
          value={value}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
              e.preventDefault()
              onCompare()
            }
          }}
        />
      </div>
      <small id={id + '-status'} className={bytes > LOCAL_JSON_BYTES ? 'breaking' : ''}>
        {busy ? 'Reading file…' : bytes.toLocaleString() + ' bytes / 1 MiB'}
      </small>
      {error && (
        <p className="error-message" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}
