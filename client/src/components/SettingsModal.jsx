import React, { useEffect, useRef, useState } from 'react'
export function SettingsModal({ onClose }) {
  const [provider, setProvider] = useState(sessionStorage.getItem('devpulse.provider') || 'gemini')
  const [key, setKey] = useState(sessionStorage.getItem('devpulse.key') || '')
  const [error, setError] = useState('')
  const panel = useRef(null)
  useEffect(() => {
    const previous = document.activeElement
    panel.current.querySelector('select').focus()
    return () => previous?.focus()
  }, [])
  function keyboard(event) {
    if (event.key === 'Escape') onClose()
    if (event.key === 'Tab') {
      const controls = [...panel.current.querySelectorAll('button,input,select')]
      const first = controls[0],
        last = controls.at(-1)
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      }
      if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }
  }
  function save(event) {
    event.preventDefault()
    try {
      sessionStorage.setItem('devpulse.provider', provider)
      if (key) sessionStorage.setItem('devpulse.key', key)
      else sessionStorage.removeItem('devpulse.key')
      onClose()
    } catch {
      setError('Session storage is unavailable in this browser.')
    }
  }
  return (
    <div className="modal-backdrop">
      <form
        ref={panel}
        className="panel settings-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-title"
        onKeyDown={keyboard}
        onSubmit={save}
      >
        <h2 id="settings-title">Provider settings</h2>
        <p>
          Keys stay in this browser tab session. Live adapters are not available in this release.
        </p>
        <label>
          Provider
          <select value={provider} onChange={(event) => setProvider(event.target.value)}>
            <option value="gemini">Gemini</option>
            <option value="groq">Groq</option>
          </select>
        </label>
        <label>
          Session API key
          <input
            type="password"
            autoComplete="off"
            value={key}
            onChange={(event) => setKey(event.target.value)}
          />
        </label>
        {error && <p role="alert">{error}</p>}
        <div className="actions">
          <button type="submit">Save session</button>
          <button type="button" onClick={() => setKey('')}>
            Clear key
          </button>
          <button type="button" onClick={onClose}>
            Close
          </button>
        </div>
      </form>
    </div>
  )
}
