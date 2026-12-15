import React, { useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { parseInput } from '../services/compatibility.js'
import { Icon, CopyButton } from './Controls.jsx'

const tokens = /"(?:[^"\\]|\\.)*"|[{}\[\]:,]|[^\s"{}\[\]:,]+/g
// Reindent valid JSON without converting numbers, escapes or duplicate keys.
export function formatJson(text, label) {
  parseInput(text, label)
  let depth = 0,
    output = '',
    previous = ''
  for (const [token] of text.matchAll(tokens)) {
    const closes = token === '}' || token === ']'
    const opened = previous === '{' || previous === '['
    if (closes) depth--
    if ((closes && !opened) || (!closes && opened) || previous === ',')
      output += '\n' + '  '.repeat(depth)
    if (previous === ':') output += ' '
    output += token
    if (output.length > 1048576) throw new Error(label + ' would exceed 1 MiB after formatting.')
    if ((token === '{' || token === '[') && ++depth > 65)
      throw new Error(label + ' exceeds the supported depth.')
    previous = token
  }
  parseInput(output, label)
  return output
}
function highlight(text) {
  if (!text || text.length > 32768) return null
  const parts = []
  let end = 0
  for (const match of text.matchAll(tokens)) {
    const value = match[0],
      index = match.index
    if (parts.length > 6000) return null
    parts.push(text.slice(end, index))
    end = index + value.length
    const kind = value.startsWith('"')
      ? /^\s*:/.test(text.slice(end))
        ? 'key'
        : 'string'
      : /^[\d-]/.test(value)
        ? 'number'
        : /^(true|false|null)$/.test(value)
          ? 'literal'
          : ''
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
  const bytes = useMemo(() => new TextEncoder().encode(value).length, [value])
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
    if (selected.size > 1048576) return onError(label + ' exceeds 1 MiB.')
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
          aria-invalid={!!error || bytes > 1048576}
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
      <small id={id + '-status'} className={bytes > 1048576 ? 'breaking' : ''}>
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
